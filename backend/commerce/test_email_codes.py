"""Email codes: confirming a new account and resetting a forgotten password."""

from datetime import timedelta
from unittest import mock

from django.core import mail
from django.test import override_settings
from django.utils import timezone

from .models import Customer, EmailCode
from .tests import Api

PASSWORD = "Kent-Strong-Pass-2026"


class EmailCodeTests(Api):
    def sign_up(self, email="sara@example.org", **extra):
        return self.call("post", "/api/account/register", {
            "email": email, "password": PASSWORD, "firstName": "سارة", **extra,
        })

    def login(self, email="sara@example.org", password=PASSWORD):
        return self.call("post", "/api/account/login", {"email": email, "password": password})

    def test_a_new_account_signs_in_only_after_the_emailed_code(self):
        r = self.sign_up()
        self.assertEqual(r.status_code, 202, r.content)
        self.assertEqual(r.json()["code"], "unverified")
        self.assertNotIn("customer", r.json())
        self.assertEqual(len(mail.outbox), 1)
        code = self.emailed_code("sara@example.org")
        # Only a hash of the code is stored.
        self.assertNotIn(code, EmailCode.objects.get().code_hash)

        # Signing in before confirming asks for the code again (no new email
        # within the first minute).
        r = self.login()
        self.assertEqual((r.status_code, r.json()["code"]), (403, "unverified"))
        self.assertEqual(len(mail.outbox), 1)
        # A wrong password says nothing about the account.
        self.assertEqual(self.login(password="wrong-pass-123").status_code, 401)

        wrong = "000000" if code != "000000" else "111111"
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": wrong, "password": PASSWORD})
        self.assertEqual((r.status_code, r.json()["code"]), (400, "invalid"))
        # Arabic-Indic digits from an Arabic keyboard are accepted.
        arabic = code.translate(str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩"))
        r = self.call("post", "/api/account/verify", {"email": "Sara@Example.org", "code": arabic, "password": PASSWORD})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["customer"]["emailVerified"])
        # The code works once; the account now signs in normally.
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": code, "password": PASSWORD})
        self.assertEqual(r.json()["code"], "verified")
        self.assertEqual(self.login().status_code, 200)

    def test_codes_expire_and_allow_five_wrong_attempts(self):
        self.sign_up()
        code = self.emailed_code("sara@example.org")
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(4):
            self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": wrong, "password": PASSWORD})
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": wrong, "password": PASSWORD})
        self.assertEqual(r.json()["code"], "attempts")
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": code, "password": PASSWORD})
        self.assertEqual(r.json()["code"], "attempts")

        # A new code (after the one-minute wait) replaces the old one.
        EmailCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
        r = self.call("post", "/api/account/verify/resend", {"email": "sara@example.org"})
        self.assertEqual(r.status_code, 200, r.content)
        fresh = self.emailed_code("sara@example.org")
        EmailCode.objects.filter(used_at__isnull=True).update(expires_at=timezone.now() - timedelta(seconds=1))
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": fresh, "password": PASSWORD})
        self.assertEqual(r.json()["code"], "expired")

    def test_resending_waits_a_minute_and_hides_unknown_accounts(self):
        self.sign_up()
        r = self.call("post", "/api/account/verify/resend", {"email": "sara@example.org"})
        self.assertEqual(r.status_code, 429)
        self.assertGreater(r.json()["wait"], 0)
        r = self.call("post", "/api/account/verify/resend", {"email": "nobody@example.org"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_an_unconfirmed_registration_does_not_hold_the_email(self):
        self.sign_up(firstName="غريب")
        # The real owner registers the same address and confirms it.
        r = self.sign_up(firstName="سارة", password="Owner-Pass-2026x")
        self.assertEqual(r.status_code, 202)
        self.assertEqual(Customer.objects.count(), 1)
        customer = Customer.objects.get()
        self.assertEqual(customer.first_name, "سارة")
        self.assertEqual(self.login().status_code, 401)  # the first password is gone

    def test_an_account_used_before_codes_were_on_is_not_taken_over(self):
        with override_settings(KENT_EMAIL_CODES=False):
            self.assertEqual(self.sign_up(firstName="سارة").status_code, 201)
        customer = Customer.objects.get()
        self.assertFalse(customer.email_verified)
        # Codes are switched on; someone else registers the same email.
        r = self.sign_up(firstName="غريب", password="Stranger-Pass-2026")
        self.assertEqual((r.status_code, r.json()["code"]), (409, "exists"))
        customer.refresh_from_db()
        self.assertEqual(customer.first_name, "سارة")
        self.assertEqual(self.login(password="Stranger-Pass-2026").status_code, 401)

    def test_the_inbox_owner_keeps_their_own_password(self):
        self.sign_up(password="Owner-Pass-2026x")
        # A stranger registers the same address before it is confirmed.
        self.sign_up(password="Stranger-Pass-2026", phone="01099999999")
        code = self.emailed_code("sara@example.org")
        # The code alone is not enough, and it is not used up.
        r = self.call("post", "/api/account/verify", {"email": "sara@example.org", "code": code})
        self.assertEqual(r.status_code, 400)
        r = self.call("post", "/api/account/verify",
                      {"email": "sara@example.org", "code": code, "password": "Owner-Pass-2026x"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Customer.objects.get().phone, "")
        self.assertEqual(self.login(password="Stranger-Pass-2026").status_code, 401)
        self.assertEqual(self.login(password="Owner-Pass-2026x").status_code, 200)

    def test_registering_again_does_not_send_email_after_email(self):
        for _ in range(3):
            r = self.sign_up()
            self.assertEqual(r.status_code, 202)
            self.assertGreater(r.json()["verification"]["wait"], 0)
        self.assertEqual(len(mail.outbox), 1)

    def test_disposable_addresses_are_refused(self):
        for email in ("x@mailinator.com", "x@sub.yopmail.com", "x@temp-mail.org"):
            r = self.sign_up(email)
            self.assertEqual(r.status_code, 400, email)
            self.assertEqual(r.json()["fields"]["email"], "invalid")
        self.assertFalse(Customer.objects.exists())

    def test_a_failed_send_keeps_no_code(self):
        with mock.patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("smtp down")):
            r = self.sign_up()
        self.assertEqual((r.status_code, r.json()["code"]), (503, "send_failed"))
        self.assertFalse(EmailCode.objects.exists())

    def test_forgot_password_sets_a_new_one_with_the_emailed_code(self):
        cid = self.register("hala@example.org")
        mail.outbox.clear()
        # Unknown addresses get the same answer and no email.
        r = self.call("post", "/api/account/password/forgot", {"email": "nobody@example.org"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)
        r = self.call("post", "/api/account/password/forgot", {"email": "Hala@example.org", "locale": "en"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("password reset", mail.outbox[0].subject)
        code = self.emailed_code("hala@example.org")

        weak = self.call("post", "/api/account/password/reset",
                         {"email": "hala@example.org", "code": code, "password": "123"})
        self.assertEqual(weak.json()["code"], "invalid")
        r = self.call("post", "/api/account/password/reset",
                      {"email": "hala@example.org", "code": code, "password": "Brand-New-Pass-2026"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["customer"]["id"], cid)
        self.assertEqual(self.login("hala@example.org").status_code, 401)
        self.assertEqual(self.login("hala@example.org", "Brand-New-Pass-2026").status_code, 200)
        # The code was used up.
        again = self.call("post", "/api/account/password/reset",
                          {"email": "hala@example.org", "code": code, "password": "Other-New-Pass-2026"})
        self.assertEqual(again.json()["code"], "expired")

    def test_only_known_email_providers_can_register(self):
        for email in ("x@asdasd.com", "x@kentwnl.com", "x@gmail.co"):
            r = self.sign_up(email)
            self.assertEqual(r.status_code, 400, email)
            self.assertEqual(r.json()["fields"]["email"], "provider")
        for domain in ("gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"):
            self.assertEqual(self.sign_up(f"x@{domain.upper()}").status_code, 202, domain)

    @override_settings(KENT_EMAIL_CODES=False)
    def test_without_an_email_account_customers_sign_in_straight_away(self):
        r = self.call("get", "/api/account/codes")
        self.assertEqual(r.json(), {"enabled": False})
        r = self.sign_up("noor@gmail.com")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertFalse(r.json()["customer"]["emailVerified"])
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.login("noor@gmail.com").status_code, 200)
        # Nobody can take over the address by registering it again.
        self.assertEqual(self.sign_up("noor@gmail.com").status_code, 409)
        for path, body in (
            ("verify", {"email": "noor@gmail.com", "code": "123456"}),
            ("verify/resend", {"email": "noor@gmail.com"}),
            ("password/forgot", {"email": "noor@gmail.com"}),
            ("password/reset", {"email": "noor@gmail.com", "code": "123456", "password": PASSWORD}),
        ):
            r = self.call("post", f"/api/account/{path}", body)
            self.assertEqual((r.status_code, r.json()["code"]), (503, "unavailable"), path)
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(KENT_TEST_AUTOVERIFY_DOMAIN="example.com")
    def test_the_browser_test_domain_needs_no_code(self):
        r = self.sign_up("tester@example.com")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.json()["customer"]["emailVerified"])
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.sign_up("real@example.org").status_code, 202)
