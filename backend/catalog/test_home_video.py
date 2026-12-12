from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AuditEntry


class HomeVideoTests(TestCase):
    public = "/api/v1/storefront/home-video"
    admin = "/api/v1/home-video"
    first = "a" * 64 + ".mp4"
    second = "b" * 64 + ".webm"

    def staff(self):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Service {settings.KENT_SERVICE_TOKEN}",
            HTTP_X_KENT_STAFF_ROLE="ADMIN",
        )
        return client

    def test_upload_replace_hide_and_delete(self):
        self.assertIn(self.client.get(self.admin).status_code, (401, 403))
        self.assertEqual(self.client.get(self.public).json(), {"video": None})
        staff = self.staff()
        self.assertEqual(staff.put(self.admin, {"video": "../x.mp4"}, format="json").status_code, 400)
        saved = staff.put(self.admin, {"video": self.first, "title": " طقم ليلك "}, format="json").json()
        self.assertEqual(saved["title"], "طقم ليلك")
        self.assertIsNone(saved["removedVideo"])
        self.assertEqual(self.client.get(self.public).json()["video"]["src"], f"/home-videos/{self.first}")
        replaced = staff.put(self.admin, {"video": self.second}, format="json").json()
        self.assertEqual(replaced["removedVideo"], self.first)
        staff.put(self.admin, {"enabled": False}, format="json")
        self.assertEqual(self.client.get(self.public).json(), {"video": None})
        deleted = staff.delete(self.admin).json()
        self.assertEqual(deleted["removedVideo"], self.second)
        self.assertEqual(deleted["video"], "")
        self.assertTrue(AuditEntry.objects.filter(entity_id="home-video", action="delete").exists())
