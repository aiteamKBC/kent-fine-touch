from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AuditEntry, CustomerServiceSettings, WhatsAppSettings


class CustomerServiceTests(TestCase):
    public = "/api/v1/storefront/customer-service"
    admin = "/api/v1/customer-service/settings"

    def staff(self, role):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Service {settings.KENT_SERVICE_TOKEN}",
            HTTP_X_KENT_STAFF_ROLE=role,
        )
        return client

    def test_defaults_permissions_and_persisted_public_links(self):
        defaults = self.client.get(self.public).json()
        self.assertEqual(defaults, {
            "phone": "01021990707",
            "phoneHref": "tel:+201021990707",
            "email": "office@kentwnl.com",
            "emailHref": "mailto:office@kentwnl.com",
        })
        self.assertFalse(CustomerServiceSettings.objects.exists())
        data = {"phone": "٠١٠ ١٢٣٤ ٥٦٧٨", "email": "support+orders@example.com"}
        self.assertIn(self.client.get(self.admin).status_code, (401, 403))
        self.assertIn(self.client.put(self.admin, data, format="json").status_code, (401, 403))

        admin = self.staff("ADMIN")
        result = admin.put(self.admin, data, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        saved = {"phone": "+201012345678", "email": data["email"]}
        self.assertEqual(self.staff("SUPER_ADMIN").get(self.admin).json(), saved)
        self.assertEqual(self.client.get(self.public).json(), {
            "phone": "01012345678",
            "phoneHref": "tel:+201012345678",
            "email": data["email"],
            "emailHref": "mailto:support%2Borders@example.com",
        })
        self.assertFalse(WhatsAppSettings.objects.exists())
        audit = AuditEntry.objects.get(entity="storefront", entity_id="customer-service")
        self.assertEqual(audit.role, "ADMIN")
        self.assertEqual(audit.payload["after"], saved)

    def test_bad_contact_details_do_not_replace_settings(self):
        staff = self.staff("SUPER_ADMIN")
        bad = staff.put(self.admin, {"phone": "01210327", "email": "wrong-email"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(set(bad.json()["fields"]), {"phone", "email"})
        self.assertFalse(CustomerServiceSettings.objects.exists())
