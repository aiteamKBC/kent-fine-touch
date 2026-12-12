from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AuditEntry, CustomerReview


class CustomerReviewTests(TestCase):
    public = "/api/v1/storefront/reviews"
    admin = "/api/v1/reviews"
    image = "a" * 64 + ".webp"

    def staff(self, role="ADMIN"):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Service {settings.KENT_SERVICE_TOKEN}",
            HTTP_X_KENT_STAFF_ROLE=role,
        )
        return client

    def test_staff_only_management(self):
        self.assertIn(self.client.get(self.admin).status_code, (401, 403))
        self.assertIn(self.client.post(self.admin, {}, format="json").status_code, (401, 403))
        self.assertEqual(self.client.get(self.public).json(), {"reviews": []})

    def test_upload_hide_order_and_delete(self):
        staff = self.staff()
        bad = staff.post(self.admin, {"image": "../x.png"}, format="json")
        self.assertEqual(bad.status_code, 400)
        first = staff.post(
            self.admin,
            {"image": self.image, "customerName": " أ. محمد ", "productName": "طقم ليلك"},
            format="json",
        )
        self.assertEqual(first.status_code, 201, first.content)
        second = staff.post(self.admin, {"image": "b" * 64 + ".webp"}, format="json")
        ids = [r["id"] for r in second.json()["reviews"]]
        self.assertEqual(len(ids), 2)
        shown = self.client.get(self.public).json()["reviews"]
        self.assertEqual(shown[0]["customerName"], "أ. محمد")
        self.assertEqual(shown[0]["image"], f"/review-images/{self.image}")

        moved = staff.post(f"{self.admin}/{ids[1]}/move", {"direction": "earlier"}, format="json")
        self.assertEqual([r["id"] for r in moved.json()["reviews"]], [ids[1], ids[0]])

        staff.put(f"{self.admin}/{ids[1]}", {"visible": False}, format="json")
        self.assertEqual(len(self.client.get(self.public).json()["reviews"]), 1)

        staff.put(f"{self.admin}/settings", {"enabled": False}, format="json")
        self.assertEqual(self.client.get(self.public).json(), {"reviews": []})

        removed = staff.delete(f"{self.admin}/{ids[0]}")
        self.assertEqual(removed.json()["removedImage"], self.image)
        self.assertFalse(CustomerReview.objects.filter(pk=ids[0]).exists())
        self.assertTrue(AuditEntry.objects.filter(entity="storefront", entity_id=f"review:{ids[0]}", action="delete").exists())
