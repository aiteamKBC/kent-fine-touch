"""The React interface talks to Django directly: Django's own signed cookies,
and POST/PUT/DELETE only from this site (documentation/REACT_MIGRATION.md)."""

import json

from django.test import TestCase, override_settings

from commerce.models import Customer

from .tests import PASSWORD, staff

SITE = "http://testserver"
CUSTOMER_PASSWORD = "Kent-Strong-Pass-2026"


class Browser(TestCase):
    """Requests as a browser sends them: cookies, and Origin on writes."""

    def send(self, method, path, body=None, origin=SITE, **headers):
        extra = {f"HTTP_{k.upper().replace('-', '_')}": v for k, v in headers.items()}
        if origin:
            extra["HTTP_ORIGIN"] = origin
        return getattr(self.client, method)(
            path, data=json.dumps(body) if body is not None else None,
            content_type="application/json", **extra,
        )


class StaffSessionTests(Browser):
    def test_sign_in_use_renew_and_sign_out(self):
        staff("ahmed", "ADMIN")
        # Not from this site, or no Origin at all: refused before anything else.
        for origin in ("https://evil.example", None):
            r = self.send("post", "/api/staff/login", {"username": "ahmed", "password": PASSWORD}, origin=origin)
            self.assertEqual(r.status_code, 403)
        self.assertNotIn("kent-staff", self.client.cookies)

        r = self.send("post", "/api/staff/login", {"username": "ahmed", "password": PASSWORD})
        self.assertEqual(r.status_code, 200)
        cookie = r.cookies["kent-staff"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Strict")
        self.assertEqual(int(cookie["max-age"]), 8 * 60 * 60)

        me = self.send("get", "/api/staff/me")
        self.assertEqual(me.json()["staff"]["role"], "ADMIN")
        self.assertEqual(self.send("get", "/api/admin/orders").status_code, 200)
        # An Admin is not a Super Admin.
        self.assertEqual(self.send("get", "/api/admin/staff").status_code, 403)

        r = self.send("post", "/api/staff/session")
        self.assertEqual(r.json(), {"renewed": True})
        self.assertIn("kent-staff", r.cookies)

        self.send("post", "/api/staff/logout")
        self.assertEqual(self.send("get", "/api/staff/me").status_code, 401)
        self.assertEqual(self.send("get", "/api/admin/orders").status_code, 403)
        self.assertEqual(self.send("post", "/api/staff/session").status_code, 401)

    def test_password_change_ends_other_sessions(self):
        staff("sara", "SUPER_ADMIN")
        self.send("post", "/api/staff/login", {"username": "sara", "password": PASSWORD})
        other = self.client_class()
        other.cookies = self.client.cookies.__class__(self.client.cookies)
        r = self.send("post", "/api/staff/password", {"current": PASSWORD, "new": "Another-Strong-Pass-2027"})
        self.assertEqual(r.status_code, 200)
        # This browser keeps working; the copy of the old cookie does not.
        self.assertEqual(self.send("get", "/api/staff/me").status_code, 200)
        self.assertEqual(other.get("/api/staff/me").status_code, 401)

    def test_deactivated_account_is_signed_out(self):
        user = staff("omar", "ADMIN")
        self.send("post", "/api/staff/login", {"username": "omar", "password": PASSWORD})
        user.is_active = False
        user.save()
        self.assertEqual(self.send("get", "/api/staff/me").status_code, 401)

    def test_forged_cookie_is_ignored(self):
        staff("ahmed", "SUPER_ADMIN")
        self.client.cookies["kent-staff"] = '{"id": 1, "session": "x"}'
        self.assertEqual(self.send("get", "/api/staff/me").status_code, 401)
        self.assertEqual(self.send("get", "/api/admin/staff").status_code, 403)

    def test_identity_headers_mean_nothing(self):
        # Only the signed cookies say who is calling; headers naming a role
        # or an account are ignored.
        staff("ahmed", "SUPER_ADMIN")
        r = self.send("get", "/api/admin/orders", **{"X-Kent-Staff-Role": "SUPER_ADMIN"})
        self.assertEqual(r.status_code, 403)
        r = self.send("get", "/api/staff/me", **{"X-Kent-Staff-Id": "1"})
        self.assertEqual(r.status_code, 401)

    def test_role_preview_only_in_development(self):
        self.assertEqual(self.send("post", "/api/preview-session", {"role": "SUPER_ADMIN"}).status_code, 403)
        with override_settings(DEBUG=True):
            # Only on localhost, even in development.
            self.assertEqual(self.send("post", "/api/preview-session", {"role": "ADMIN"}).status_code, 403)
        with override_settings(DEBUG=True, ALLOWED_HOSTS=["localhost", "testserver"]):
            r = self.client.post("/api/preview-session", data=json.dumps({"role": "EDITOR"}),
                                 content_type="application/json", HTTP_HOST="localhost",
                                 HTTP_ORIGIN="http://localhost")
            self.assertEqual(r.status_code, 400)
            r = self.client.post("/api/preview-session", data=json.dumps({"role": "ADMIN"}),
                                 content_type="application/json", HTTP_HOST="localhost",
                                 HTTP_ORIGIN="http://localhost")
            self.assertEqual(r.status_code, 200)
            me = self.client.get("/api/staff/me", HTTP_HOST="localhost").json()
            self.assertEqual((me["staff"], me["preview"]["role"]), (None, "ADMIN"))
            self.assertEqual(self.client.get("/api/admin/orders", HTTP_HOST="localhost").status_code, 200)
        # The same cookie on the live site (DEBUG off) is worthless.
        self.assertEqual(self.client.get("/api/admin/orders", HTTP_HOST="testserver").status_code, 403)


@override_settings(KENT_EMAIL_CODES=False, KENT_EXTRA_EMAIL_DOMAINS=("example.com",))
class CustomerSessionTests(Browser):
    def register(self, email="mona@example.com"):
        return self.send("post", "/api/account/register", {
            "email": email, "password": CUSTOMER_PASSWORD, "firstName": "منى", "phone": "01000000000",
        })

    def test_register_sign_out_and_sign_in(self):
        r = self.register()
        self.assertEqual(r.status_code, 201, r.content)
        cookie = r.cookies["kent-customer"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(self.send("get", "/api/account/me").json()["customer"]["email"], "mona@example.com")

        # Another site cannot act for the signed-in customer.
        r = self.send("put", "/api/account/me", {"firstName": "x"}, origin="https://evil.example")
        self.assertEqual(r.status_code, 403)

        self.send("post", "/api/account/logout")
        r = self.send("get", "/api/account/me")
        self.assertEqual((r.status_code, r.json()["code"]), (401, "signed_out"))

        r = self.send("post", "/api/account/login", {"email": "mona@example.com", "password": "wrong"})
        self.assertEqual(r.status_code, 401)
        self.assertNotIn("kent-customer", r.cookies)
        r = self.send("post", "/api/account/login", {"email": "mona@example.com", "password": CUSTOMER_PASSWORD})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.send("get", "/api/account/me").status_code, 200)

    def test_cookie_of_a_deactivated_customer(self):
        self.register()
        Customer.objects.update(is_active=False)
        r = self.send("get", "/api/account/me")
        self.assertEqual((r.status_code, r.json()["code"]), (401, "signed_out"))

    def test_a_new_password_ends_the_other_sessions(self):
        self.register()
        stolen = self.client.cookies["kent-customer"].value
        r = self.send("post", "/api/account/password", {"current": CUSTOMER_PASSWORD, "new": "Kent-Changed-Pass-2026"})
        self.assertEqual(r.status_code, 200, r.content)
        # This browser stays signed in; the older cookie no longer works.
        self.assertEqual(self.send("get", "/api/account/me").status_code, 200)
        self.client.cookies["kent-customer"] = stolen
        for path in ("me", "orders", "bag"):
            self.assertEqual(self.send("get", f"/api/account/{path}").status_code, 401, path)
        self.assertFalse(self.send("get", "/api/account/session").json()["signedIn"])

    def test_guest_bag(self):
        r = self.send("get", "/api/account/bag", **{"X-Kent-Guest-Ok": "1"})
        self.assertEqual(r.status_code, 204)
        r = self.send("get", "/api/account/bag")
        self.assertEqual((r.status_code, r.json()["code"]), (401, "signed_out"))
        self.register()
        r = self.send("get", "/api/account/bag", **{"X-Kent-Guest-Ok": "1"})
        self.assertEqual(r.json()["cart"], [])


@override_settings(GOOGLE_CLIENT_ID="client-test", GOOGLE_CLIENT_SECRET="secret-test")
class GoogleBrowserTests(Browser):
    def test_start_remembers_the_attempt_and_callback_checks_it(self):
        r = self.client.get("/api/account/google/start?next=checkout")
        self.assertEqual(r.status_code, 302)
        self.assertTrue(r["Location"].startswith("https://accounts.google.com/"))
        self.assertIn("code_challenge_method=S256", r["Location"])
        self.assertIn("redirect_uri=http%3A%2F%2Ftestserver%2Fapi%2Faccount%2Fgoogle%2Fcallback", r["Location"])
        flow = r.cookies["kent-google-flow"]
        self.assertEqual(flow["path"], "/api/account/google")
        # Wrong state (another tab, or a forged link): start again.
        r = self.client.get("/api/account/google/callback?state=other&code=x")
        self.assertEqual(r["Location"], "/ar/login?google=expired")

    def test_cancelled_and_missing_attempt(self):
        r = self.client.get("/api/account/google/callback?state=x&code=y")
        self.assertEqual(r["Location"], "/ar/login?google=expired")
        start = self.client.get("/api/account/google/start")
        state = start["Location"].split("state=")[1].split("&")[0]
        r = self.client.get(f"/api/account/google/callback?state={state}&error=access_denied")
        self.assertEqual(r["Location"], "/ar/login?google=cancelled")

    @override_settings(GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET="")
    def test_not_configured(self):
        r = self.client.get("/api/account/google/start")
        self.assertEqual(r["Location"], "/ar/login?google=not_configured")

    def test_pending_without_cookie(self):
        r = self.send("get", "/api/account/google/pending")
        self.assertEqual((r.status_code, r.json()["code"]), (400, "expired"))


class WebhookTests(Browser):
    def test_paymob_webhook_is_not_held_to_the_origin_rule(self):
        # Paymob's servers send no Origin; the view checks Paymob's HMAC.
        r = self.send("post", "/api/paymob/webhook?hmac=" + "0" * 128, {"obj": {}}, origin=None)
        self.assertNotEqual(r.json().get("code"), "permission_denied")
