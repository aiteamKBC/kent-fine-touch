import json
from unittest import mock

from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.models import RequestCount


class RateLimitTests(TestCase):
    """One address may try the sign-in and contact doors only so often."""

    def setUp(self):
        # Counts are kept per fixed window (15 minutes, an hour). A slow run
        # crossing a window's end would start a new count mid-test, so the
        # clock is held still.
        now = timezone.now()
        patcher = mock.patch("kent.throttle.timezone.now", return_value=now)
        patcher.start()
        self.addCleanup(patcher.stop)

    def post(self, path, body, address="203.0.113.5"):
        return self.client.post(path, json.dumps(body), content_type="application/json",
                                REMOTE_ADDR=address, HTTP_ORIGIN="http://testserver")

    def test_guest_orders_are_limited_per_address_with_their_own_message(self):
        for _ in range(5):
            self.assertNotEqual(self.post("/api/checkout/guest", {}).status_code, 429)
        r = self.post("/api/checkout/guest", {})
        self.assertEqual((r.status_code, r.json()["code"]), (429, "too_many_orders"))

    def test_account_orders_are_limited_per_address_too(self):
        for _ in range(5):
            self.assertNotEqual(self.post("/api/checkout", {}).status_code, 429)
        r = self.post("/api/checkout", {})
        self.assertEqual((r.status_code, r.json()["code"]), (429, "order_limit"))

    def test_sign_in_is_limited_per_address(self):
        body = {"email": "nobody@example.com", "password": "wrong-password"}
        for _ in range(30):
            self.assertNotEqual(self.post("/api/account/login", body).status_code, 429)
        r = self.post("/api/account/login", body)
        self.assertEqual((r.status_code, r.json()["code"]), (429, "locked"))
        self.assertEqual(self.post("/api/staff/login", {"email": "x@example.com", "password": "y"}).status_code
                         != 429, True)
        # Another address is not affected.
        self.assertNotEqual(self.post("/api/account/login", body, address="198.51.100.7").status_code, 429)

    def test_contact_form_reply_keeps_its_own_code(self):
        for _ in range(10):
            self.post("/api/contact", {})
        r = self.post("/api/contact", {})
        self.assertEqual((r.status_code, r.json()), (429, {"error": "too_many"}))

    def test_other_requests_are_not_counted(self):
        self.client.get("/api/account/session", REMOTE_ADDR="203.0.113.5")
        self.post("/api/account/logout", {})
        self.assertFalse(RequestCount.objects.exists())

    @override_settings(KENT_RATE_LIMITS=False)
    def test_switched_off_for_development_tests(self):
        for _ in range(35):
            self.post("/api/account/login", {"email": "a@example.com", "password": "b"})
        self.assertFalse(RequestCount.objects.exists())
