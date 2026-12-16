from django.test import TestCase

from kent.testing import staff_client

from .models import AuditEntry


class HomeVideoTests(TestCase):
    public = "/api/storefront/home-video"
    admin = "/api/admin/home-video"
    first = "a" * 64 + ".mp4"
    second = "b" * 64 + ".webm"

    def staff(self):
        return staff_client("ADMIN")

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

    def test_upload_refuses_files_that_are_not_videos(self):
        body = b"not a video" * 10
        refused = staff_client().generic("POST", self.admin, body, content_type="video/mp4")
        self.assertIn(refused.status_code, (401, 403))
        bad = self.staff().generic("POST", self.admin, body, content_type="video/mp4")
        self.assertEqual(bad.status_code, 415, bad.content)
        self.assertEqual((bad.json()["error"], bad.json()["code"]), ("type", "type"))
        self.assertIn("message", bad.json())
        self.assertEqual(self.client.get(self.public).json(), {"video": None})
