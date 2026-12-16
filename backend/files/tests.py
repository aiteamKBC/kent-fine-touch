"""Files handled by Django: uploads checked by content, stored by hash, and
served by the right rules (tests use a throwaway folder, never Supabase)."""

import base64
import copy
import io
import json
import shutil

from django.conf import settings
from django.test import TestCase
from PIL import Image

from accounts.tests import PASSWORD, staff
from catalog.tests import PRODUCT

from .images import ImageFileError, is_heic, sniff, store_logo
from .storage import storage_for
from .videos import is_hevc

SITE = "http://testserver"


def png(width=40, height=30, color=(200, 30, 30)):
    out = io.BytesIO()
    Image.new("RGB", (width, height), color).save(out, "PNG")
    return out.getvalue()


def jpeg_with_location():
    """A phone photo: rotated by EXIF and carrying a GPS tag."""
    image = Image.new("RGB", (60, 20), (10, 120, 200))
    exif = Image.Exif()
    exif[0x0112] = 6  # orientation: rotate 90°
    exif[0x8825] = {1: "N", 2: (30.0, 2.0, 0.0)}  # GPS
    out = io.BytesIO()
    image.save(out, "JPEG", exif=exif)
    return out.getvalue()


def box(kind, payload=b""):
    return (8 + len(payload)).to_bytes(4, "big") + kind + payload


def mp4(codec=b"avc1", moov_first=False):
    ftyp = box(b"ftyp", b"isom\x00\x00\x02\x00isomiso2")
    moov = box(b"moov", box(b"trak", box(b"stsd", b"\x00" * 8 + codec)))
    mdat = box(b"mdat", b"\x00" * 4096)
    return ftyp + (moov + mdat if moov_first else mdat + moov)


class FilesTestCase(TestCase):
    def setUp(self):
        for area in ("uploads", "reviews", "orders", "videos"):
            root = getattr(storage_for(area), "root", None)
            if root is not None and settings.KENT_DATA_DIR in root.parents:
                shutil.rmtree(root, ignore_errors=True)

    def sign_in(self, role="SUPER_ADMIN", username="ahmed"):
        staff(username, role)
        r = self.client.post("/api/staff/login", data=json.dumps({"username": username, "password": PASSWORD}),
                             content_type="application/json", HTTP_ORIGIN=SITE)
        self.assertEqual(r.status_code, 200)

    def upload(self, data, name="photo.png", origin=SITE):
        extra = {"HTTP_ORIGIN": origin} if origin else {}
        return self.client.post("/api/admin/media", {"file": _named(data, name)}, **extra)

    def save_product(self, record):
        """Saves from the product editor as the signed-in staff member (a
        record without "id" creates a product); returns the product ID."""
        r = self.client.post("/api/admin/products", data=json.dumps(record),
                             content_type="application/json", HTTP_ORIGIN=SITE)
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()["id"]


def _named(data, name):
    file = io.BytesIO(data)
    file.name = name
    return file


class SniffTests(TestCase):
    def test_formats_come_from_the_bytes(self):
        self.assertEqual(sniff(png()), "png")
        self.assertEqual(sniff(b"\xff\xd8\xff\xe0rest"), "jpg")
        self.assertEqual(sniff(b"RIFF\x00\x00\x00\x00WEBPVP8 "), "webp")
        self.assertIsNone(sniff(b"<svg xmlns='http://www.w3.org/2000/svg'/>"))
        self.assertTrue(is_heic(b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00"))
        self.assertFalse(is_heic(b"\x00\x00\x00\x18ftypavif\x00\x00\x00\x00"))


class UploadTests(FilesTestCase):
    def test_staff_upload_is_cleaned_and_deduplicated(self):
        self.sign_in()
        r = self.upload(jpeg_with_location(), "IMG_0001.jpg")
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertRegex(body["url"], r"^/uploads/[a-f0-9]{64}\.jpg$")
        # The EXIF orientation is applied, then dropped with the location.
        self.assertEqual((body["width"], body["height"]), (20, 60))
        stored = storage_for("uploads").get(body["url"].split("/")[-1])
        self.assertNotIn(0x8825, Image.open(io.BytesIO(stored)).getexif())
        again = self.upload(jpeg_with_location(), "copy.jpg")
        self.assertEqual((again.status_code, again.json()["url"]), (200, body["url"]))

    def test_refusals(self):
        self.assertEqual(self.upload(png()).status_code, 403)  # not signed in
        self.sign_in("ADMIN", "omar")
        self.assertEqual(self.upload(png(), origin="https://evil.example").status_code, 403)
        r = self.upload(b"<svg onload=alert(1)>", "x.png")
        self.assertEqual((r.status_code, r.json()["code"]), (415, "type"))
        r = self.upload(png()[:40], "cut.png")
        self.assertEqual((r.status_code, r.json()["code"]), (415, "corrupt"))
        r = self.upload(b"\x89PNG" + b"\x00" * (10 * 1024 * 1024 + 1), "big.png")
        self.assertEqual(r.status_code, 413)

    def test_upload_address_follows_product_visibility(self):
        self.sign_in()
        url = self.upload(png()).json()["url"]
        # Not used by a visible product: staff only.
        self.assertEqual(self.client.get(url).status_code, 200)
        anonymous = self.client_class()
        self.assertEqual(anonymous.get(url).status_code, 404)
        record = {k: v for k, v in copy.deepcopy(PRODUCT).items() if k != "id"}
        record["images"] = [{"url": url, "alt": "", "position": 1}]
        product_id = self.save_product(record)
        r = anonymous.get(url)
        self.assertEqual((r.status_code, r["Content-Type"]), (200, "image/png"))
        self.assertIn("immutable", r["Cache-Control"])
        self.save_product({**record, "id": product_id, "status": "Hidden"})
        self.assertEqual(anonymous.get(url).status_code, 404)
        self.assertEqual(anonymous.get("/uploads/../../.env").status_code, 404)


class ReviewImageTests(FilesTestCase):
    def test_upload_show_and_delete(self):
        self.sign_in()
        r = self.client.post("/api/admin/reviews", {
            "image": _named(png(3000, 3000), "review.png"), "customerName": "منى", "productName": "طقم",
        }, HTTP_ORIGIN=SITE)
        self.assertEqual(r.status_code, 201, r.content)
        review = r.json()["reviews"][0]
        self.assertEqual(review["customerName"], "منى")
        name = review["image"]
        stored = Image.open(io.BytesIO(storage_for("reviews").get(name)))
        self.assertEqual((stored.format, stored.size), ("WEBP", (1400, 1400)))
        self.assertEqual(self.client_class().get(f"/review-images/{name}").status_code, 200)
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.delete(f"/api/admin/reviews/{review['id']}", HTTP_ORIGIN=SITE)
        self.assertEqual(r.status_code, 200)
        self.assertFalse(storage_for("reviews").exists(name))

    def test_not_an_image(self):
        self.sign_in()
        r = self.client.post("/api/admin/reviews", {"image": _named(b"hello", "a.png")}, HTTP_ORIGIN=SITE)
        self.assertEqual((r.status_code, r.json()["error"], r.json()["code"]), (415, "type", "type"))


class OrderFileTests(FilesTestCase):
    def test_logo_is_private(self):
        logo = "data:image/png;base64," + base64.b64encode(png()).decode()
        address = store_logo(logo)
        self.assertRegex(address, r"^/order-files/[a-f0-9]{64}\.png$")
        self.assertEqual(self.client.get(address).status_code, 404)
        self.sign_in("ADMIN", "omar")
        r = self.client.get(address)
        self.assertEqual((r.status_code, r["Cache-Control"]), (200, "private, no-store"))
        for bad in ("data:image/svg+xml;base64,PHN2Zz4=", "/order-files/" + "a" * 64 + ".png",
                    "data:image/png;base64," + base64.b64encode(b"x" * 2_000_000).decode()):
            with self.assertRaises(ImageFileError):
                store_logo(bad)


class HomeVideoTests(FilesTestCase):
    def post_video(self, data, title="فيديو"):
        from urllib.parse import quote

        return self.client.generic("POST", "/api/admin/home-video", data, content_type="video/mp4",
                                   HTTP_ORIGIN=SITE, HTTP_X_VIDEO_TITLE=quote(title))

    def test_hevc_detection(self):
        import tempfile

        for codec, moov_first, expected in ((b"avc1", False, False), (b"hvc1", False, True), (b"hev1", True, True)):
            with tempfile.NamedTemporaryFile(delete=False) as f:
                f.write(mp4(codec, moov_first))
            self.assertEqual(is_hevc(f.name), expected)

    def test_upload_replace_serve_and_delete(self):
        self.sign_in()
        self.assertEqual(self.post_video(mp4(b"hvc1")).json()["code"], "codec")
        self.assertEqual(self.post_video(b"not a video at all").json()["code"], "type")
        r = self.post_video(mp4())
        self.assertEqual(r.status_code, 200, r.content)
        first = r.json()["video"]
        self.assertEqual(r.json()["title"], "فيديو")
        storefront = self.client_class().get("/api/storefront/home-video").json()["video"]
        self.assertEqual(storefront["src"], f"/home-videos/{first}")

        whole = self.client.get(storefront["src"])
        self.assertEqual((whole.status_code, len(whole.content)), (200, len(mp4())))
        part = self.client.get(storefront["src"], HTTP_RANGE="bytes=0-9")
        self.assertEqual((part.status_code, part["Content-Range"]), (206, f"bytes 0-9/{len(mp4())}"))
        self.assertEqual(self.client.get(storefront["src"], HTTP_RANGE="bytes=999999-").status_code, 416)

        r = self.post_video(mp4(moov_first=True))
        second = r.json()["video"]
        self.assertEqual(r.json()["removedVideo"], first)
        self.assertFalse(storage_for("videos").exists(first))
        self.client.delete("/api/admin/home-video", HTTP_ORIGIN=SITE)
        self.assertFalse(storage_for("videos").exists(second))

    def test_staff_only(self):
        self.assertEqual(self.post_video(mp4()).status_code, 403)
