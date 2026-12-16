"""Role and session rules. Staff sessions are Django's signed kent-staff
cookie (kent/browser_session.py) and the role comes from the database
(kent/permissions.py). accounts/test_browser.py
already covers forged cookies, password changes and deactivated accounts."""

import time
from unittest import mock

from django.test import SimpleTestCase, override_settings

from kent import browser_session as sessions
from kent.permissions import PERMISSIONS, ROLES, can, permissions_for
from kent.testing import ApiTestCase, role_user

from .models import StaffProfile


class RoleRules(SimpleTestCase):
    def test_only_super_admin_and_admin(self):
        # TS: "only SUPER_ADMIN and ADMIN are active roles"
        self.assertEqual(ROLES, ("SUPER_ADMIN", "ADMIN"))
        self.assertEqual(sorted(PERMISSIONS), ["ADMIN", "SUPER_ADMIN"])
        self.assertEqual(sorted(StaffProfile.Role.values), ["ADMIN", "SUPER_ADMIN"])
        for permission in ("products:read", "products:write"):
            self.assertFalse(can("EDITOR", permission))
        self.assertEqual(permissions_for("EDITOR"), frozenset())

    def test_permission_sets_are_unchanged(self):
        # TS: "SUPER_ADMIN and ADMIN permissions are unchanged"
        admin = {"products:read", "products:write", "content:write", "design:write", "orders:read",
                 "orders:write", "customers:read", "customers:password", "payments:write", "reports:read"}
        self.assertEqual(PERMISSIONS["ADMIN"], admin)
        self.assertEqual(PERMISSIONS["SUPER_ADMIN"],
                         admin | {"orders:delete", "customers:delete", "staff:write", "technical:write"})
        for permission in ("technical:write", "staff:write", "customers:delete", "orders:delete"):
            self.assertFalse(can("ADMIN", permission))
        self.assertFalse(can(None, "products:read"))


class SessionRules(ApiTestCase):
    def me(self, cookie):
        self.client.cookies.clear()
        if cookie is not None:
            self.client.cookies[sessions.STAFF_COOKIE] = cookie
        return self.client.get("/api/staff/me")

    def test_active_roles_sign_and_verify(self):
        # TS: "active role sessions still sign and verify; expiry and tampering fail"
        for role in ROLES:
            r = self.me(sessions.staff_cookie_value(role_user(role)))
            self.assertEqual((r.status_code, r.json()["staff"]["role"]), (200, role))

    def test_expired_tampered_or_foreign_cookies_fail(self):
        cookie = sessions.staff_cookie_value(role_user("ADMIN"))
        with override_settings(SECRET_KEY="other-secret-" + "x" * 40):
            self.assertEqual(self.me(cookie).status_code, 401)
        later = time.time() + sessions.STAFF_AGE + 1
        with mock.patch("django.core.signing.time.time", return_value=later):
            self.assertEqual(self.me(cookie).status_code, 401)
        for bad in (cookie + ".extra", cookie + ":extra", ""):
            self.assertEqual(self.me(bad).status_code, 401, bad)
        self.assertEqual(self.me(cookie).status_code, 200)

    def editor_cookie(self):
        """An account stored with the removed EDITOR role (written around the
        model's choices, as an old database row would be)."""
        user = role_user("ADMIN")
        StaffProfile.objects.filter(user=user).update(role="EDITOR")
        user.refresh_from_db()
        return sessions.staff_cookie_value(user)

    def test_editor_session_is_never_promoted(self):
        # TS: "existing EDITOR sessions are rejected, not promoted" (no permissions anywhere)
        cookie = self.editor_cookie()
        for path in ("/api/admin/products", "/api/admin/orders", "/api/admin/staff"):
            self.client.cookies.clear()
            self.client.cookies[sessions.STAFF_COOKIE] = cookie
            self.assertIn(self.client.get(path).status_code, (401, 403), path)

    def test_editor_session_is_rejected(self):
        # A validly signed cookie for an account still marked EDITOR is signed out.
        self.assertEqual(self.me(self.editor_cookie()).status_code, 401)
