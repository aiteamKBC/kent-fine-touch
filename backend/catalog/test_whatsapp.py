from urllib.parse import parse_qs, urlsplit

from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AuditEntry, WhatsAppSettings


class WhatsAppTests(TestCase):
    public = "/api/v1/storefront/whatsapp"
    admin = "/api/v1/whatsapp/settings"
    messages = {"messageAr": "مرحبًا & أهلًا", "messageEn": "Hello & welcome"}

    def staff(self, role):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Service {settings.KENT_SERVICE_TOKEN}",
            HTTP_X_KENT_STAFF_ROLE=role,
        )
        return client

    def test_staff_only_settings_and_public_locale_specific_links(self):
        self.assertIn(self.client.get(self.admin).status_code, (401, 403))
        self.assertIn(self.client.put(self.admin).status_code, (401, 403))
        admin = self.staff("ADMIN")
        self.assertFalse(WhatsAppSettings.objects.exists())
        existing = self.client.get(self.public).json()
        self.assertEqual(existing["links"]["ar"], "https://wa.me/201276478888")
        self.assertTrue(existing["enabled"])

        result = admin.put(
            self.admin,
            {"enabled": True, "phone": "٠٠٢٠ (١٠) ١٢٣٤-٥٦٧٨", **self.messages},
            format="json",
        )
        self.assertEqual(result.status_code, 200, result.content)
        saved = self.staff("SUPER_ADMIN").get(self.admin).json()
        self.assertEqual(saved, {"enabled": True, "phone": "201012345678", **self.messages})
        audit = AuditEntry.objects.get(entity="storefront", entity_id="whatsapp")
        self.assertEqual(audit.role, "ADMIN")
        self.assertEqual(audit.payload["after"], saved)
        links = self.client.get(self.public).json()["links"]
        for locale, message_key in (("ar", "messageAr"), ("en", "messageEn")):
            with self.subTest(locale=locale):
                url = urlsplit(links[locale])
                self.assertEqual((url.scheme, url.netloc, url.path), ("https", "wa.me", "/201012345678"))
                self.assertEqual(parse_qs(url.query), {"text": [self.messages[message_key]]})

    def test_invalid_number_disabling_and_clearing(self):
        staff = self.staff("SUPER_ADMIN")
        data = {"enabled": False, "phone": "201012345678", "messageAr": "", "messageEn": ""}
        self.assertEqual(staff.put(self.admin, data, format="json").status_code, 200)
        disabled = self.client.get(self.public).json()
        self.assertFalse(disabled["enabled"])
        self.assertEqual(disabled["links"]["en"], "https://wa.me/201012345678")

        for phone in ("12345678", "2012bad000", "https://wa.me/201012345678"):
            with self.subTest(phone=phone):
                invalid = staff.put(self.admin, {**data, "phone": phone}, format="json")
                self.assertEqual(invalid.status_code, 400)
                self.assertIn("phone", invalid.json()["fields"])
        self.assertEqual(staff.get(self.admin).json(), data)

        self.assertEqual(staff.put(self.admin, {**data, "enabled": True, "phone": ""}, format="json").status_code, 200)
        self.assertEqual(self.client.get(self.public).json(), {"enabled": False, "links": None})
