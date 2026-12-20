"""Supabase Storage (the live site's files), tested against a small fake of
its REST API: no network, and never the real project."""

import base64
import io
import json
import urllib.error
from unittest import mock
from urllib.parse import urlsplit

from django.test import TestCase, override_settings

from . import storage
from .images import store_logo
from .storage import StorageError, delivery_url, storage_for
from .tests import png

CONFIG = {"url": "https://fake.supabase.co", "key": "sb_secret_test"}
NAME = "a" * 64 + ".png"


class FakeSupabase:
    """Buckets in memory, answering the calls SupabaseStorage makes."""

    def __init__(self):
        self.objects = {}  # "bucket/path" -> (bytes, content type)
        self.calls = []
        self.fail_uploads = False

    def __call__(self, request, timeout=None):
        method, url = request.get_method(), request.full_url
        self.calls.append((method, url))
        assert request.get_header("Apikey") == CONFIG["key"]
        assert request.get_header("Authorization") == f"Bearer {CONFIG['key']}"
        path = urlsplit(url).path.removeprefix("/storage/v1/object/")
        data = request.data.read() if hasattr(request.data, "read") else request.data
        if method == "POST" and path.startswith("list/"):
            bucket = path.removeprefix("list/")
            prefix = json.loads(data)["prefix"]
            folder = f"{bucket}/{prefix}/" if prefix else f"{bucket}/"
            page = [{"id": key, "name": key.removeprefix(folder), "updated_at": "2026-12-20T10:00:00Z"}
                    for key in self.objects if key.startswith(folder) and "/" not in key.removeprefix(folder)]
            return self.reply(200, json.dumps(page).encode())
        if method == "POST":
            if self.fail_uploads:
                return self.error(500, b'{"error":"boom"}')
            self.objects[path] = (data, request.get_header("Content-type"))
            return self.reply(200, b"{}")
        if method == "DELETE":
            for prefix in json.loads(data)["prefixes"]:
                self.objects.pop(f"{path}/{prefix}", None)
            return self.reply(200, b"[]")
        if path not in self.objects:
            # Supabase answers a missing object with 400 and "not_found".
            return self.error(400, b'{"statusCode":"404","error":"not_found"}')
        return self.reply(200, b"" if method == "HEAD" else self.objects[path][0])

    @staticmethod
    def reply(status, body):
        response = mock.MagicMock()
        response.__enter__.return_value = response
        response.status = status
        response.read.return_value = body
        return response

    @staticmethod
    def error(status, body):
        raise urllib.error.HTTPError("", status, "error", {}, io.BytesIO(body))


@override_settings(KENT_SUPABASE=CONFIG)
class SupabaseStorageTests(TestCase):
    def setUp(self):
        self.fake = FakeSupabase()
        patcher = mock.patch.object(storage.urllib.request, "urlopen", self.fake)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_each_area_uses_its_bucket(self):
        self.assertEqual(storage_for("uploads").kind, "supabase")
        for area, key in (("uploads", "product-images/uploads/"), ("reviews", "review-images/"),
                          ("orders", "order-files/"), ("videos", "product-images/videos/")):
            name = NAME if area != "videos" else "b" * 64 + ".mp4"
            if area == "reviews":
                name = "c" * 64 + ".webp"
            with self.subTest(area=area):
                storage_for(area).put(name, b"data", "application/octet-stream")
                self.assertIn(key + name, self.fake.objects)

    def test_put_get_exists_list_and_remove(self):
        files = storage_for("orders")
        self.assertFalse(files.exists(NAME))
        self.assertIsNone(files.get(NAME))  # missing: None, not an error
        files.put(NAME, b"logo", "image/png")
        self.assertEqual(self.fake.objects[f"order-files/{NAME}"], (b"logo", "image/png"))
        self.assertTrue(files.exists(NAME))
        self.assertEqual(files.get(NAME), b"logo")
        self.assertEqual([entry["name"] for entry in files.list()], [NAME])
        files.remove(NAME)
        self.assertFalse(files.exists(NAME))
        files.remove(NAME)  # removing twice is harmless

    def test_private_files_have_no_public_address(self):
        self.assertIsNone(storage_for("orders").public_url(NAME))
        self.assertEqual(storage_for("uploads").public_url(NAME),
                         f"{CONFIG['url']}/storage/v1/object/public/product-images/uploads/{NAME}")

    def test_bad_names_never_reach_supabase(self):
        for bad in ("../secret.png", "a.png", NAME.replace(".png", ".svg"), f"x/{NAME}"):
            with self.subTest(name=bad), self.assertRaises(ValueError):
                storage_for("orders").get(bad)
        self.assertEqual(self.fake.calls, [])

    def test_a_failed_upload_is_an_error(self):
        self.fake.fail_uploads = True
        with self.assertRaises(StorageError):
            storage_for("uploads").put(NAME, b"x", "image/png")

    def test_product_photos_are_served_from_supabase(self):
        self.assertEqual(delivery_url(f"/uploads/{NAME}"),
                         f"{CONFIG['url']}/storage/v1/object/public/product-images/uploads/{NAME}")
        self.assertEqual(delivery_url("/media/abc123.webp"),
                         f"{CONFIG['url']}/storage/v1/object/public/product-images/media/abc123.webp")
        self.assertEqual(delivery_url("https://cdn.shopify.com/x.png"), "https://cdn.shopify.com/x.png")

    def test_a_customer_logo_goes_to_the_private_bucket(self):
        address = store_logo("data:image/png;base64," + base64.b64encode(png()).decode())
        name = address.removeprefix("/order-files/")
        self.assertIn(f"order-files/{name}", self.fake.objects)
        self.assertTrue(storage_for("orders").exists(name))
