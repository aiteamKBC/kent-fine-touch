from django.test import TestCase

from kent.testing import staff_client

from .models import AuditEntry, SocialLinks


class SocialLinksTests(TestCase):
    public = "/api/storefront/social-links"
    admin = "/api/admin/social-links"

    def staff(self, role):
        return staff_client(role)

    def test_defaults_permissions_and_saved_links(self):
        self.assertEqual(self.client.get(self.public).json(), {
            "instagram": "https://instagram.com/kentwnlegy",
            "facebook": "https://facebook.com/Kentwnl",
        })
        data = {"instagram": "www.instagram.com/kent.store/", "facebook": ""}
        self.assertIn(self.client.put(self.admin, data, format="json").status_code, (401, 403))
        result = self.staff("ADMIN").put(self.admin, data, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        saved = {"instagram": "https://www.instagram.com/kent.store", "facebook": ""}
        self.assertEqual(result.json(), saved)
        self.assertEqual(self.client.get(self.public).json(), saved)
        audit = AuditEntry.objects.get(entity="storefront", entity_id="social-links")
        self.assertEqual(audit.payload["after"], saved)

    def test_links_must_point_at_their_network(self):
        staff = self.staff("SUPER_ADMIN")
        for bad in (
            {"instagram": "https://example.com/kent", "facebook": ""},
            {"instagram": "javascript:alert(1)", "facebook": ""},
            {"instagram": "", "facebook": "https://instagram.com/kent"},
            {"instagram": "https://instagram.com/", "facebook": ""},
        ):
            response = staff.put(self.admin, bad, format="json")
            self.assertEqual(response.status_code, 400, bad)
        self.assertFalse(SocialLinks.objects.exists())
