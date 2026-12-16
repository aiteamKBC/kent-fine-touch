"""Test helper: calls the API the way the React interface does. Identity
comes from Django's signed cookies, and writes carry this site's Origin.

    class MyTests(ApiTestCase):
        def test_x(self):
            self.call("get", "/api/admin/orders", role="ADMIN")
            self.call("post", "/api/checkout", {...}, customer=customer.id)

Each call stands alone: it sends only the cookies its arguments name
(role=, customer=), never ones an earlier reply set. A role is a staff
account named after it (test-admin, test-super-admin), created on first use.
An Admin account has every section, like the development role preview.
"""

import json

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import StaffProfile

from . import browser_session as sessions

SITE = "http://testserver"
ROLE_PASSWORD = "Kent-Role-Test-Pass-2026"


def role_user(role):
    """The staff account used for `role` in tests (created on first use)."""
    username = "test-" + role.lower().replace("_", "-")
    users = get_user_model().objects
    user = users.filter(username=username).select_related("staff").first()
    if user is None:
        user = users.create_user(username, f"{username}@kent.test", ROLE_PASSWORD)
        StaffProfile.objects.create(user=user, role=role)
    return user


def staff_client(role=None, customer=None):
    """An APIClient signed in as `role` (and/or a customer) that sends this
    site's Origin, for tests written with client.get/put/post."""
    client = APIClient()
    if role:
        client.cookies[sessions.STAFF_COOKIE] = sessions.staff_cookie_value(role_user(role))
    if customer:
        client.cookies[sessions.CUSTOMER_COOKIE] = sessions.customer_cookie_value(customer)
    client.credentials(HTTP_ORIGIN=SITE)
    return client


class ApiCalls:
    """Mixin for TestCase classes (uses self.client)."""

    def call(self, method, path, body=None, *, role=None, customer=None, origin=SITE, files=None, **headers):
        self.client.cookies.clear()
        if role:
            self.client.cookies[sessions.STAFF_COOKIE] = sessions.staff_cookie_value(role_user(role))
        if customer:
            self.client.cookies[sessions.CUSTOMER_COOKIE] = sessions.customer_cookie_value(customer)
        extra = {f"HTTP_{k.upper().replace('-', '_')}": v for k, v in headers.items()}
        if origin and method.lower() not in ("get", "head", "options"):
            extra["HTTP_ORIGIN"] = origin
        send = getattr(self.client, method.lower())
        if files is not None:
            # Multipart: form fields plus uploaded files.
            return send(path, data={**(body or {}), **files}, **extra)
        return send(
            path, data=json.dumps(body) if body is not None else None,
            content_type="application/json", **extra,
        )


class ApiTestCase(ApiCalls, TestCase):
    pass
