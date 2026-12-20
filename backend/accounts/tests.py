import json

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from catalog.models import AuditEntry, Product, Variant
from kent import browser_session as sessions

from .models import StaffProfile

PASSWORD = "Kent-Staff-Pass-2026"
SITE = "http://testserver"


def signed_in(user):
    """The signed staff cookie a browser holds once `user` has signed in
    (with the account's current session key)."""
    return sessions.staff_cookie_value(user)


def staff(username, role, active=True):
    user = get_user_model().objects.create_user(username, f"{username}@kent.test", PASSWORD, is_active=active)
    StaffProfile.objects.create(user=user, role=role)
    user.refresh_from_db()
    return user


class Api(TestCase):
    def call(self, method, path, body=None, session=None, origin=SITE, **headers):
        """A browser request: only the staff cookie given (none by default),
        and this site's Origin on changes."""
        self.client.cookies.clear()
        if session:
            self.client.cookies[sessions.STAFF_COOKIE] = session
        extra = {f"HTTP_{k.upper().replace('-', '_')}": v for k, v in headers.items()}
        if origin and method not in ("get", "head", "options"):
            extra["HTTP_ORIGIN"] = origin
        return getattr(self.client, method)(
            path, data=json.dumps(body) if body is not None else None,
            content_type="application/json", **extra,
        )

    def as_preview(self, role, method, path, body=None):
        """The development role preview (DEBUG, on localhost): a role with no
        staff account."""
        local = {"HTTP_HOST": "localhost", "HTTP_ORIGIN": "http://localhost"}
        with override_settings(DEBUG=True, ALLOWED_HOSTS=["localhost", "testserver"]):
            self.client.cookies.clear()
            started = self.client.post("/api/preview-session", data=json.dumps({"role": role}),
                                       content_type="application/json", **local)
            self.assertEqual(started.status_code, 200, started.content)
            return getattr(self.client, method)(
                path, data=json.dumps(body) if body is not None else None,
                content_type="application/json", **local,
            )


class StaffLoginTests(Api):
    def test_login_by_username_or_email_and_lockout(self):
        ahmed = staff("ahmed", "SUPER_ADMIN")
        staff("old", "ADMIN", active=False)
        ok = self.call("post", "/api/staff/login", {"username": "AHMED", "password": PASSWORD})
        # The sign-in is the signed cookie, never a value in the reply.
        self.assertEqual(set(ok.json()), {"staff"})
        self.assertEqual(self.client.get("/api/staff/me").json()["staff"]["id"], ahmed.pk)
        signed_in = ok.json()["staff"]
        self.assertIn("staff:write", signed_in.pop("permissions"))
        self.assertEqual(signed_in, {
            "id": ahmed.pk, "username": "ahmed", "name": "ahmed", "firstName": "ahmed", "lastName": "", "email": "ahmed@kent.test", "role": "SUPER_ADMIN",
        })
        self.assertEqual(
            self.call("post", "/api/staff/login", {"username": "ahmed@kent.test", "password": PASSWORD}).status_code, 200
        )
        # Deactivated accounts and unknown users get the same answer as a wrong password.
        for body in ({"username": "old", "password": PASSWORD}, {"username": "nobody", "password": "x"}):
            r = self.call("post", "/api/staff/login", body)
            self.assertEqual((r.status_code, r.json()["code"]), (401, "credentials"))
        for _ in range(5):
            self.call("post", "/api/staff/login", {"username": "ahmed", "password": "wrong"})
        self.assertEqual(
            self.call("post", "/api/staff/login", {"username": "ahmed", "password": PASSWORD}).status_code, 429
        )
        # A POST that does not come from this site is refused.
        self.assertEqual(self.call("post", "/api/staff/login", {}, origin=None).status_code, 403)
        self.assertEqual(self.call("post", "/api/staff/login", {"username": "ahmed", "password": PASSWORD},
                                   origin="https://evil.example").status_code, 403)

    def test_role_comes_from_the_account(self):
        sara = staff("sara", "ADMIN")
        # Old identity headers mean nothing; the role is the stored one.
        me = self.call("get", "/api/staff/me", session=signed_in(sara), **{"X-Kent-Staff-Role": "SUPER_ADMIN"})
        self.assertEqual(me.json()["staff"]["role"], "ADMIN")
        self.assertEqual(self.call("get", "/api/admin/staff", session=signed_in(sara),
                                   **{"X-Kent-Staff-Role": "SUPER_ADMIN"}).status_code, 403)
        self.assertEqual(self.call("get", "/api/admin/orders", session=signed_in(sara)).status_code, 200)
        # A deactivated account loses access immediately.
        sara.is_active = False
        sara.save()
        self.assertEqual(self.call("get", "/api/admin/orders", session=signed_in(sara)).status_code, 403)
        self.assertEqual(self.call("get", "/api/staff/me", session=signed_in(sara)).status_code, 401)
        # The cookie of an account that no longer exists is worthless.
        gone = staff("gone", "SUPER_ADMIN")
        gone_cookie = signed_in(gone)
        gone.delete()
        self.assertEqual(self.call("get", "/api/staff/me", session=gone_cookie).status_code, 401)
        # A session from before a password change no longer works.
        sara.is_active = True
        sara.save()
        old = signed_in(sara)
        sara.set_password("Another-Staff-Pass-2026")
        sara.save()
        self.assertEqual(self.call("get", "/api/staff/me", session=old).status_code, 401)
        self.assertEqual(self.call("get", "/api/staff/me", session=signed_in(sara)).status_code, 200)
        # An unsigned cookie naming the account is ignored.
        forged = json.dumps({"id": sara.pk, "session": sara.get_session_auth_hash()})
        self.assertEqual(self.call("get", "/api/staff/me", session=forged).status_code, 401)

    def test_audit_names_the_person(self):
        sara = staff("sara", "ADMIN")
        product = Product.objects.create(
            id="p1", handle="p1", title_ar="طقم", status="Active", category="crystal",
            customization={"enabled": False, "name": False, "text": False, "logo": False, "instructions": False,
                           "limit": 40, "charge": 0, "preparation": {"ar": "", "en": ""}},
        )
        Variant.objects.create(id="v1", product=product, price=100)
        r = self.call("post", "/api/admin/products", {"id": "p1", "action": "delete"}, session=signed_in(sara))
        self.assertEqual(r.status_code, 200, r.content)
        entry = AuditEntry.objects.get()
        self.assertEqual((entry.actor, entry.role), ("staff:sara", "ADMIN"))


class DjangoAdministrationTests(TestCase):
    path = f"/{settings.KENT_ADMIN_PATH}"

    def test_only_super_admins_and_sensitive_data_is_read_only(self):
        ahmed = staff("ahmed", "SUPER_ADMIN")
        sara = staff("sara", "ADMIN")
        self.assertTrue(ahmed.is_staff and ahmed.is_superuser)
        self.assertFalse(sara.is_staff or sara.is_superuser)
        # Admins cannot sign in to Django Administration.
        self.client.login(username="sara", password=PASSWORD)
        self.assertEqual(self.client.get(self.path).status_code, 302)
        self.client.logout()

        Product.objects.create(id="p1", handle="p1", title_ar="طقم", status="Active", category="crystal",
                               source={"rows": [{"Cost": "PRIVATE-COST-7731"}]})
        self.client.login(username="ahmed", password=PASSWORD)
        self.assertEqual(self.client.get(self.path).status_code, 200)
        self.assertEqual(self.client.get(f"{self.path}auth/user/").status_code, 200)
        detail = self.client.get(f"{self.path}catalog/product/p1/change/")
        self.assertEqual(detail.status_code, 200)
        self.assertNotContains(detail, "PRIVATE-COST-7731")  # private Shopify rows hidden
        self.assertNotContains(detail, 'name="_save"')  # view only
        changed = self.client.post(f"{self.path}catalog/product/p1/change/", {"title_ar": "تغيير"})
        self.assertEqual(changed.status_code, 403)
        self.assertEqual(self.client.get(f"{self.path}commerce/order/add/").status_code, 403)
        self.assertEqual(Product.objects.get().title_ar, "طقم")

        # Changing a role in the staff profile updates Django access.
        profile = sara.staff
        profile.role = "SUPER_ADMIN"
        profile.save()
        sara.refresh_from_db()
        self.assertTrue(sara.is_staff and sara.is_superuser)


class StaffManagementTests(Api):
    """Super Admin staff management, invitations and own password."""

    def setUp(self):
        self.ahmed = staff("ahmed", "SUPER_ADMIN")
        self.sara = staff("sara", "ADMIN")

    def as_(self, user, method, path, body=None):
        user.refresh_from_db()
        return self.call(method, path, body, session=signed_in(user))

    def invite(self, email="new@kent.test", role="ADMIN", by=None):
        return self.as_(by or self.ahmed, "post", "/api/admin/staff", {"email": email, "role": role})

    def test_only_super_admins_manage_staff(self):
        for method, path, body in (
            ("get", "/api/admin/staff", None),
            ("post", "/api/admin/staff", {"email": "x@kent.test", "role": "ADMIN"}),
            ("post", f"/api/admin/staff/members/{self.ahmed.pk}", {"action": "deactivate"}),
        ):
            self.assertEqual(self.as_(self.sara, method, path, body).status_code, 403, path)
        # The development preview Admin is refused too.
        self.assertEqual(self.as_preview("ADMIN", "get", "/api/admin/staff").status_code, 403)
        listed = self.as_(self.ahmed, "get", "/api/admin/staff").json()
        self.assertEqual([m["username"] for m in listed["members"]], ["ahmed", "sara"])
        self.assertTrue(listed["members"][0]["self"])
        self.assertNotIn("password", json.dumps(listed))

    def test_accepting_locks_the_invitation_without_an_optional_join(self):
        """PostgreSQL answers 500 to FOR UPDATE on an outer join; SQLite does not."""
        token = self.invite("mona@kent.test").json()["invitation"]["token"]
        with CaptureQueriesContext(connection) as queries:
            self.call("post", f"/api/staff/invite/{token}", {})
        read = [q["sql"] for q in queries if 'FROM "accounts_staffinvitation"' in q["sql"]]
        self.assertEqual(len(read), 1)
        self.assertNotIn("JOIN", read[0])

    def test_an_invitation_link_works_once_and_signs_the_new_member_in(self):
        created = self.invite("Mona@Kent.test", "SUPER_ADMIN")
        self.assertEqual(created.status_code, 201, created.content)
        invitation = created.json()["invitation"]
        self.assertEqual((invitation["email"], invitation["role"], invitation["invitedBy"]),
                         ("mona@kent.test", "SUPER_ADMIN", "ahmed"))
        token = invitation["token"]
        # Only the random nonce is stored, never the link.
        from .models import StaffInvitation
        self.assertNotIn(token.split(".")[1], json.dumps(list(StaffInvitation.objects.values()), default=str))
        # The same email cannot be invited twice, or invited when it has an account.
        self.assertEqual(self.invite("mona@kent.test").json()["code"], "invited")
        self.assertEqual(self.invite("SARA@kent.test").json()["code"], "member")
        self.assertEqual(self.invite("not-an-email").status_code, 400)
        self.assertEqual(self.invite(role="EDITOR").status_code, 400)

        shown = self.call("get", f"/api/staff/invite/{token}").json()["invitation"]
        self.assertEqual(shown, {"email": "mona@kent.test", "role": "SUPER_ADMIN", "invitedBy": "ahmed"})
        for bad in ("1.abc", f"{invitation['id']}.{'0' * 64}", "x", f"{token}0"):
            self.assertEqual(self.call("get", f"/api/staff/invite/{bad}").json()["code"], "invalid", bad)

        weak = self.call("post", f"/api/staff/invite/{token}", {"firstName": "", "password": "123"})
        self.assertEqual(set(weak.json()["fields"]), {"firstName", "password"})
        accepted = self.call("post", f"/api/staff/invite/{token}",
                             {"firstName": "Mona", "lastName": "Ali", "password": "Kent-Mona-Pass-2026"})
        self.assertEqual(accepted.status_code, 201, accepted.content)
        mona = get_user_model().objects.get(email="mona@kent.test")
        # The reply signs her in with the cookie (no session value in the reply).
        self.assertEqual(set(accepted.json()), {"staff"})
        self.assertIn(sessions.STAFF_COOKIE, accepted.cookies)
        self.assertEqual(self.client.get("/api/staff/me").json()["staff"]["username"], "mona@kent.test")
        self.assertEqual((mona.staff.role, mona.get_full_name(), mona.is_superuser), ("SUPER_ADMIN", "Mona Ali", True))
        # Used once: the link now says so, and cannot make a second account.
        again = self.call("post", f"/api/staff/invite/{token}",
                          {"firstName": "X", "password": "Kent-Mona-Pass-2026"})
        self.assertEqual((again.status_code, again.json()["code"]), (410, "used"))
        self.assertEqual(get_user_model().objects.filter(email__iexact="mona@kent.test").count(), 1)
        # She signs in with her email.
        self.assertEqual(self.call("post", "/api/staff/login",
                                   {"username": "mona@kent.test", "password": "Kent-Mona-Pass-2026"}).status_code, 200)
        self.assertEqual(self.as_(self.ahmed, "get", "/api/admin/staff").json()["invitations"], [])
        actions = list(AuditEntry.objects.filter(entity="staff").values_list("action", "actor"))
        self.assertEqual(actions, [("invite", "staff:ahmed"), ("invite_accepted", "staff:mona@kent.test")])

    def test_a_cancelled_invitation_stops_working(self):
        invitation = self.invite().json()["invitation"]
        self.assertEqual(self.as_(self.ahmed, "post", f"/api/admin/staff/invitations/{invitation['id']}",
                                  {"action": "revoke"}).status_code, 200)
        self.assertEqual(self.as_(self.ahmed, "post", f"/api/admin/staff/invitations/{invitation['id']}",
                                  {"action": "revoke"}).status_code, 409)
        gone = self.call("post", f"/api/staff/invite/{invitation['token']}",
                         {"firstName": "New", "password": "Kent-New-Pass-2026"})
        self.assertEqual((gone.status_code, gone.json()["code"]), (410, "revoked"))
        self.assertFalse(get_user_model().objects.filter(email="new@kent.test").exists())
        # A new invitation for the same email is allowed after cancelling.
        self.assertEqual(self.invite().status_code, 201)

    def test_roles_deactivation_unlock_and_password_reset(self):
        path = f"/api/admin/staff/members/{self.sara.pk}"
        promoted = self.as_(self.ahmed, "post", path, {"action": "role", "role": "SUPER_ADMIN"})
        self.assertEqual(promoted.json()["member"]["role"], "SUPER_ADMIN")
        self.sara.refresh_from_db()
        self.assertTrue(self.sara.is_superuser)
        self.as_(self.ahmed, "post", path, {"action": "role", "role": "ADMIN"})
        # Deactivated: signed out at once, cannot sign in; reactivated: can.
        old_session = signed_in(self.sara)
        self.assertFalse(self.as_(self.ahmed, "post", path, {"action": "deactivate"}).json()["member"]["active"])
        self.assertEqual(self.call("get", "/api/staff/me", session=old_session).status_code, 401)
        login = {"username": "sara", "password": PASSWORD}
        self.assertEqual(self.call("post", "/api/staff/login", login).status_code, 401)
        self.as_(self.ahmed, "post", path, {"action": "activate"})
        self.assertEqual(self.call("post", "/api/staff/login", login).status_code, 200)
        # Locked after five wrong passwords; the Super Admin unlocks.
        for _ in range(5):
            self.call("post", "/api/staff/login", {"username": "sara", "password": "wrong"})
        self.assertTrue(self.as_(self.ahmed, "get", "/api/admin/staff").json()["members"][1]["locked"])
        self.assertEqual(self.call("post", "/api/staff/login", login).status_code, 429)
        self.assertFalse(self.as_(self.ahmed, "post", path, {"action": "unlock"}).json()["member"]["locked"])
        self.assertEqual(self.call("post", "/api/staff/login", login).status_code, 200)
        # A new password: weak ones refused; it ends her open sessions.
        session = signed_in(self.sara)
        self.assertEqual(self.as_(self.ahmed, "post", path, {"action": "password", "password": "short"}).status_code, 400)
        self.assertEqual(self.as_(self.ahmed, "post", path,
                                  {"action": "password", "password": "Kent-Sara-New-2026"}).status_code, 200)
        self.assertEqual(self.call("get", "/api/staff/me", session=session).status_code, 401)
        self.assertEqual(self.call("post", "/api/staff/login",
                                   {"username": "sara", "password": "Kent-Sara-New-2026"}).status_code, 200)
        entries = AuditEntry.objects.filter(entity="staff")
        self.assertEqual(list(entries.values_list("action", flat=True)),
                         ["role", "role", "deactivate", "activate", "unlock", "password_reset"])
        self.assertNotIn("Kent-Sara-New-2026", json.dumps([e.payload for e in entries]))

    def test_no_self_lockout_and_always_one_super_admin(self):
        mine = f"/api/admin/staff/members/{self.ahmed.pk}"
        for body in ({"action": "deactivate"}, {"action": "role", "role": "ADMIN"},
                     {"action": "password", "password": "Kent-Ahmed-New-2026"}):
            self.assertEqual(self.as_(self.ahmed, "post", mine, body).json()["code"], "self")
        # Even someone else with the Super Admin role (here the development
        # preview, which has no account) cannot remove the last active one.
        self.assertEqual(self.as_preview("SUPER_ADMIN", "post", mine, {"action": "deactivate"}).json()["code"],
                         "last_super_admin")
        self.assertEqual(self.as_preview("SUPER_ADMIN", "post", mine,
                                         {"action": "role", "role": "ADMIN"}).json()["code"], "last_super_admin")
        mona = staff("mona", "SUPER_ADMIN")
        self.assertEqual(self.as_(mona, "post", mine, {"action": "deactivate"}).status_code, 200)
        self.ahmed.refresh_from_db()
        self.assertFalse(self.ahmed.is_active)

    def test_a_super_admin_deletes_an_account_for_good(self):
        path = f"/api/admin/staff/members/{self.sara.pk}"
        old_session = signed_in(self.sara)
        # An Admin cannot; nobody deletes their own account.
        self.assertEqual(self.as_(self.sara, "post", path, {"action": "delete"}).status_code, 403)
        mine = f"/api/admin/staff/members/{self.ahmed.pk}"
        self.assertEqual(self.as_(self.ahmed, "post", mine, {"action": "delete"}).json()["code"], "self")
        # The last active Super Admin stays.
        self.assertEqual(self.as_preview("SUPER_ADMIN", "post", mine, {"action": "delete"}).json()["code"],
                         "last_super_admin")
        done = self.as_(self.ahmed, "post", path, {"action": "delete"})
        self.assertEqual((done.status_code, done.json()), (200, {"deleted": True}))
        self.assertFalse(get_user_model().objects.filter(pk=self.sara.pk).exists())
        self.assertFalse(StaffProfile.objects.filter(user_id=self.sara.pk).exists())
        # Signed out at once, cannot sign in, gone from the list; the history
        # keeps her name.
        self.assertEqual(self.call("get", "/api/staff/me", session=old_session).status_code, 401)
        self.assertEqual(self.call("post", "/api/staff/login",
                                   {"username": "sara", "password": PASSWORD}).status_code, 401)
        members = self.as_(self.ahmed, "get", "/api/admin/staff").json()["members"]
        self.assertNotIn(self.sara.pk, [m["id"] for m in members])
        entry = AuditEntry.objects.get(entity="staff", action="deleted")
        self.assertEqual(entry.payload["username"], "sara")
        self.assertEqual(self.as_(self.ahmed, "post", path, {"action": "delete"}).status_code, 404)

    def test_a_name_never_shows_an_email(self):
        self.sara.first_name, self.sara.last_name = "Sara", "sara@gmail.com"
        self.sara.save()
        me = self.as_(self.sara, "get", "/api/staff/me").json()["staff"]
        self.assertEqual((me["name"], me["firstName"]), ("Sara", "Sara"))
        self.sara.first_name, self.sara.last_name = "", ""
        self.sara.save()
        me = self.as_(self.sara, "get", "/api/staff/me").json()["staff"]
        self.assertEqual((me["name"], me["firstName"]), ("sara", "sara"))
        # Accepting an invitation refuses an email typed into a name box.
        token = self.invite().json()["invitation"]["token"]
        refused = self.call("post", f"/api/staff/invite/{token}",
                            {"firstName": "Mona", "lastName": "mona@gmail.com", "password": "Kent-New-Pass-2026"})
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(set(refused.json()["fields"]), {"lastName"})

    def test_staff_change_their_own_name(self):
        path = "/api/staff/profile"
        self.assertEqual(self.call("post", path, {"firstName": "X"}).status_code, 401)
        for body, field in (({"firstName": " "}, "firstName"),
                            ({"firstName": "sara@gmail.com"}, "firstName"),
                            ({"firstName": "Sara", "lastName": "x" * 151}, "lastName")):
            refused = self.as_(self.sara, "post", path, body)
            self.assertEqual((refused.status_code, set(refused.json()["fields"])), (400, {field}))
        done = self.as_(self.sara, "post", path, {"firstName": " سارة ", "lastName": "علي"})
        self.assertEqual(done.status_code, 200)
        self.assertEqual((done.json()["staff"]["name"], done.json()["staff"]["firstName"]), ("سارة علي", "سارة"))
        self.assertEqual(self.as_(self.sara, "get", "/api/staff/me").json()["staff"]["firstName"], "سارة")
        entry = AuditEntry.objects.get(entity="staff", action="profile_changed")
        self.assertEqual((entry.payload["before"], entry.payload["after"]), ("sara", "سارة علي"))
        # Saving the same name again writes nothing new.
        self.as_(self.sara, "post", path, {"firstName": "سارة", "lastName": "علي"})
        self.assertEqual(AuditEntry.objects.filter(entity="staff", action="profile_changed").count(), 1)

    def test_staff_change_their_own_password(self):
        path = "/api/staff/password"
        wrong = self.as_(self.sara, "post", path, {"current": "nope", "new": "Kent-Sara-Own-2026"})
        self.assertEqual(wrong.json()["code"], "current")
        weak = self.as_(self.sara, "post", path, {"current": PASSWORD, "new": "12345678"})
        self.assertIn("new", weak.json()["fields"])
        old = signed_in(self.sara)
        done = self.as_(self.sara, "post", path, {"current": PASSWORD, "new": "Kent-Sara-Own-2026"})
        self.assertEqual(done.status_code, 200)
        self.assertEqual(set(done.json()), {"staff"})
        # This browser gets a fresh cookie and stays signed in; the old one ends.
        self.assertEqual(self.client.get("/api/staff/me").status_code, 200)
        self.assertEqual(self.call("get", "/api/staff/me", session=old).status_code, 401)
        # Without a staff account (development preview) there is nothing to change.
        self.assertEqual(self.as_preview("ADMIN", "post", path, {"current": "x", "new": "y"}).status_code, 401)


class SectionAccessTests(Api):
    """An Admin opens only the sections a Super Admin ticked, from either door."""

    setUp = StaffManagementTests.setUp
    as_ = StaffManagementTests.as_

    def test_an_admin_opens_only_the_granted_sections(self):
        path = f"/api/admin/staff/members/{self.sara.pk}"
        # Existing Admins keep every section.
        self.assertEqual(self.as_(self.ahmed, "get", "/api/admin/staff").json()["members"][1]["sections"],
                         ["orders", "orders_status", "orders_payment", "customers", "products", "design", "reports"])
        none = self.as_(self.ahmed, "post", path, {"action": "role", "role": "ADMIN", "sections": []})
        self.assertEqual((none.status_code, none.json()["code"]), (400, "no_sections"))
        # Orders only, without changing status or recording payments; the
        # order actions bring Orders with them.
        done = self.as_(self.ahmed, "post", path, {"action": "role", "role": "ADMIN", "sections": ["orders", "junk"]})
        self.assertEqual(done.json()["member"]["sections"], ["orders"])
        me = self.as_(self.sara, "get", "/api/staff/me").json()["staff"]
        self.assertEqual(me["permissions"], ["orders:read"])
        self.assertEqual(self.as_(self.sara, "get", "/api/admin/orders").status_code, 200)
        for method, route, data in (("get", "/api/admin/customers", None),
                                    ("get", "/api/admin/history/transactions", None),
                                    ("post", "/api/admin/orders/1", {"action": "status", "status": "confirmed"}),
                                    ("post", "/api/admin/orders/1", {"action": "paid"})):
            self.assertEqual(self.as_(self.sara, method, route, data).status_code, 403, (route, data))
        with_actions = self.as_(self.ahmed, "post", path,
                                {"action": "role", "role": "ADMIN", "sections": ["orders_payment"]})
        self.assertEqual(with_actions.json()["member"]["sections"], ["orders", "orders_payment"])
        # Super Admins always have everything, whatever is stored.
        promoted = self.as_(self.ahmed, "post", path, {"action": "role", "role": "SUPER_ADMIN", "sections": ["orders"]})
        self.assertEqual(len(promoted.json()["member"]["sections"]), 7)
        self.sara.refresh_from_db()
        self.assertIsNone(self.sara.staff.sections)
        actions = list(AuditEntry.objects.filter(entity="staff").values_list("action", flat=True))
        self.assertEqual(actions, ["sections", "sections", "role"])

    def test_invited_admins_get_the_ticked_sections(self):
        empty = self.as_(self.ahmed, "post", "/api/admin/staff",
                         {"email": "new@kent.test", "role": "ADMIN", "sections": []})
        self.assertEqual(empty.json()["code"], "no_sections")
        made = self.as_(self.ahmed, "post", "/api/admin/staff",
                        {"email": "new@kent.test", "role": "ADMIN", "sections": ["products", "reports"]})
        invitation = made.json()["invitation"]
        self.assertEqual(invitation["sections"], ["products", "reports"])
        self.call("post", f"/api/staff/invite/{invitation['token']}",
                  {"firstName": "New", "password": "Kent-New-Pass-2026"})
        new = get_user_model().objects.get(email="new@kent.test")
        self.assertEqual(new.staff.sections, ["products", "reports"])
        self.assertEqual(self.as_(new, "get", "/api/admin/orders").status_code, 403)


class DjangoAdministrationStaffTests(TestCase):
    """Django Administration manages staff with the store's rules."""

    path = f"/{settings.KENT_ADMIN_PATH}auth/user/"

    def setUp(self):
        self.ahmed = staff("ahmed", "SUPER_ADMIN")
        self.sara = staff("sara", "ADMIN")
        self.client.force_login(self.ahmed)

    def change(self, user, **changes):
        user.refresh_from_db()
        profile = user.staff
        data = {
            "username": user.username, "email": user.email, "first_name": user.first_name,
            "last_name": user.last_name, "role": profile.role,
            "sections": profile.sections or [], "is_active": "on" if user.is_active else "",
            "last_login_0": "", "last_login_1": "", "date_joined_0": "2026-01-01", "date_joined_1": "00:00:00",
        }
        data.update(changes)
        data = {k: v for k, v in data.items() if v not in ("", None)}
        return self.client.post(f"{self.path}{user.pk}/change/", data)

    def test_add_a_staff_member_in_one_step(self):
        page = self.client.get(f"{self.path}add/")
        self.assertContains(page, "الأقسام المتاحة")
        added = self.client.post(f"{self.path}add/", {
            "email": "Mona@Kent.test", "first_name": "Mona", "last_name": "Ali",
            "password1": "Kent-Mona-Pass-2026", "password2": "Kent-Mona-Pass-2026",
            "role": "ADMIN", "sections": ["orders", "customers"],
        })
        self.assertEqual(added.status_code, 302, added.content.decode()[:3000])
        mona = get_user_model().objects.get(email="mona@kent.test")
        self.assertEqual((mona.username, mona.staff.role, mona.staff.sections, mona.is_staff),
                         ("mona@kent.test", "ADMIN", ["orders", "customers"], False))
        # She signs in to the store administration with her email.
        api = Api()
        api.client = self.client_class()
        r = api.call("post", "/api/staff/login", {"username": "mona@kent.test", "password": "Kent-Mona-Pass-2026"})
        self.assertEqual(r.json()["staff"]["permissions"],
                         ["customers:password", "customers:read", "orders:read"])
        # An email already used cannot make a second account.
        again = self.client.post(f"{self.path}add/", {
            "email": "SARA@kent.test", "password1": "Kent-X-Pass-2026", "password2": "Kent-X-Pass-2026",
            "role": "ADMIN", "sections": ["orders"],
        })
        self.assertEqual(again.status_code, 200)
        self.assertEqual(get_user_model().objects.filter(email__iexact="sara@kent.test").count(), 1)
        entry = AuditEntry.objects.get(entity="staff")
        self.assertEqual((entry.action, entry.actor, entry.payload["via"]), ("created", "staff:ahmed", "django-admin"))

    def test_sections_role_and_guards_match_the_store(self):
        self.assertEqual(self.change(self.sara, sections=["reports"]).status_code, 302)
        self.sara.refresh_from_db()
        self.assertEqual(self.sara.staff.sections, ["reports"])
        # An Admin needs at least one section.
        self.assertEqual(self.change(self.sara, sections=[]).status_code, 200)
        # Nobody demotes or deactivates themselves; the last Super Admin stays.
        for changes in ({"role": "ADMIN", "sections": ["orders"]}, {"is_active": ""}):
            r = self.change(self.ahmed, **changes)
            self.assertEqual(r.status_code, 200)
            self.assertContains(r, "لا يمكنك تغيير دورك أو إيقاف حسابك بنفسك.")
        mona = staff("mona", "SUPER_ADMIN")
        self.client.force_login(mona)
        self.assertEqual(self.change(self.ahmed, is_active="").status_code, 302)

        self.ahmed.refresh_from_db()
        self.assertFalse(self.ahmed.is_active)
        r = self.change(mona, role="ADMIN", sections=["orders"])
        self.assertContains(r, "لا يمكنك تغيير دورك أو إيقاف حسابك بنفسك.")
        actions = list(AuditEntry.objects.filter(entity="staff").values_list("action", flat=True))
        self.assertEqual(actions, ["sections", "deactivate"])

    def test_one_lock_for_both_doors(self):
        self.client.logout()
        for _ in range(3):
            self.assertFalse(self.client.login(username="sara", password="wrong"))
        api = Api()
        api.client = self.client_class()
        for _ in range(2):
            api.call("post", "/api/staff/login", {"username": "sara", "password": "wrong"})
        # Five wrong attempts across both doors lock the account at both.
        self.assertEqual(api.call("post", "/api/staff/login",
                                  {"username": "sara", "password": PASSWORD}).status_code, 429)
        promoted = self.sara.staff
        promoted.role = "SUPER_ADMIN"
        promoted.save()
        self.assertFalse(self.client.login(username="sara", password=PASSWORD))
        # A password set in Django Administration clears the lock and ends sessions.
        self.client.force_login(self.ahmed)
        old = signed_in(self.sara)
        r = self.client.post(f"{self.path}{self.sara.pk}/password/",
                             {"password1": "Kent-Sara-New-2026", "password2": "Kent-Sara-New-2026",
                              "usable_password": "true"})
        self.assertEqual(r.status_code, 302)
        self.assertEqual(api.call("get", "/api/staff/me", session=old).status_code, 401)
        self.client.logout()
        self.assertTrue(self.client.login(username="sara", password="Kent-Sara-New-2026"))
        self.assertEqual(AuditEntry.objects.filter(entity="staff").get().action, "password_reset")
