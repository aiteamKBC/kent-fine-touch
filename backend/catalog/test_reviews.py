import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image

from kent.testing import staff_client

from .models import AuditEntry, CustomerReview


def screenshot(color, name="review.png"):
    data = io.BytesIO()
    Image.new("RGB", (40, 60), color).save(data, "PNG")
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/png")


class CustomerReviewTests(TestCase):
    public = "/api/storefront/reviews"
    admin = "/api/admin/reviews"

    def staff(self, role="ADMIN"):
        return staff_client(role)

    def test_staff_only_management(self):
        self.assertIn(self.client.get(self.admin).status_code, (401, 403))
        self.assertIn(staff_client().post(self.admin, {"image": screenshot("red")}).status_code, (401, 403))
        self.assertEqual(self.client.get(self.public).json(), {"reviews": []})
        self.assertFalse(CustomerReview.objects.exists())

    def test_upload_errors(self):
        staff = self.staff()
        # The image must be an uploaded file (a stored image name is not accepted).
        named = staff.post(self.admin, {"image": "a" * 64 + ".webp"}, format="json")
        self.assertEqual(named.status_code, 400)
        self.assertEqual((named.json()["error"], named.json()["code"]), ("type", "missing"))
        fake = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
        bad = staff.post(self.admin, {"image": fake})
        self.assertEqual(bad.status_code, 415, bad.content)
        self.assertEqual(bad.json()["error"], "type")
        self.assertIn("message", bad.json())
        self.assertFalse(CustomerReview.objects.exists())

    def test_upload_hide_order_and_delete(self):
        staff = self.staff()
        first = staff.post(
            self.admin,
            {"image": screenshot("red"), "customerName": " أ. محمد ", "productName": "طقم ليلك"},
        )
        self.assertEqual(first.status_code, 201, first.content)
        image = first.json()["reviews"][0]["image"]
        self.assertRegex(image, r"^[a-f0-9]{64}\.webp$")
        second = staff.post(self.admin, {"image": screenshot("blue")})
        ids = [r["id"] for r in second.json()["reviews"]]
        self.assertEqual(len(ids), 2)
        shown = self.client.get(self.public).json()["reviews"]
        self.assertEqual(shown[0]["customerName"], "أ. محمد")
        self.assertEqual(shown[0]["image"], f"/review-images/{image}")

        moved = staff.post(f"{self.admin}/{ids[1]}/move", {"direction": "earlier"}, format="json")
        self.assertEqual([r["id"] for r in moved.json()["reviews"]], [ids[1], ids[0]])

        staff.put(f"{self.admin}/{ids[1]}", {"visible": False}, format="json")
        self.assertEqual(len(self.client.get(self.public).json()["reviews"]), 1)

        staff.put(self.admin, {"enabled": False}, format="json")
        self.assertEqual(self.client.get(self.public).json(), {"reviews": []})

        removed = staff.delete(f"{self.admin}/{ids[0]}")
        self.assertEqual(removed.json()["removedImage"], image)
        self.assertFalse(CustomerReview.objects.filter(pk=ids[0]).exists())
        self.assertTrue(AuditEntry.objects.filter(entity="storefront", entity_id=f"review:{ids[0]}", action="delete").exists())
