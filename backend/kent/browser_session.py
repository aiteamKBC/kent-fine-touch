"""Browser sessions: Django signs and reads the sign-in cookies itself.

The React interface talks to this API directly, on the same domain. Django
sets these cookies; all of them are httpOnly, so page scripts cannot read them.

- ``kent-staff``: a staff account. Signed, lasts 8 hours and is renewed while
  the dashboard is open (``staff/session``). It carries the account's
  session-auth-hash, so a password change ends every other open session.
  ``SameSite=Strict``.
- ``kent-customer``: a store customer. Signed, lasts 30 days. It carries a key
  derived from the password, so a new password ends every other session.
  ``SameSite=Lax``, so a customer coming back from Google or Paymob is still
  signed in.
- ``kent-preview``: the development role preview. Only with DEBUG, and only
  on localhost.

Every POST, PUT and DELETE sent by a browser must come from this site: its
``Origin`` header must name this host (see ``same_origin``). Together with
the SameSite cookies, this protects against cross-site request forgery.
"""

import uuid
from urllib.parse import urlsplit

from django.conf import settings
from django.core import signing
from django.utils.crypto import constant_time_compare, salted_hmac

STAFF_COOKIE = "kent-staff"
CUSTOMER_COOKIE = "kent-customer"
PREVIEW_COOKIE = "kent-preview"
STAFF_AGE = 8 * 60 * 60
CUSTOMER_AGE = 30 * 24 * 60 * 60

_STAFF_SALT = "kent.browser.staff-session"
_CUSTOMER_SALT = "kent.browser.customer-session"
_PREVIEW_SALT = "kent.browser.role-preview"


def _secure():
    return not settings.DEBUG


def _set(response, name, value, max_age, samesite, path="/"):
    response.set_cookie(
        name, value, max_age=max_age, path=path, secure=_secure(),
        httponly=True, samesite=samesite,
    )
    return response


def _clear(response, name, samesite, path="/"):
    response.delete_cookie(name, path=path, samesite=samesite)
    return response


# ---------- Staff ----------
def staff_cookie_value(user):
    """The signed staff cookie: the account and its current session key (so a
    password change ends the other sessions)."""
    return signing.dumps({"id": user.pk, "session": user.get_session_auth_hash()}, salt=_STAFF_SALT)


def sign_in_staff(response, user):
    """Signs this browser in as `user` (also after a password change, with
    the new session key) and ends any development role preview."""
    _set(response, STAFF_COOKIE, staff_cookie_value(user), STAFF_AGE, "Strict")
    return _clear(response, PREVIEW_COOKIE, "Strict")


def sign_out_staff(response):
    _clear(response, STAFF_COOKIE, "Strict")
    return _clear(response, PREVIEW_COOKIE, "Strict")


def staff_from_cookie(request):
    """The active staff account named by a valid cookie, or None. The role and
    sections always come from the database."""
    raw = request.COOKIES.get(STAFF_COOKIE)
    if not raw:
        return None
    try:
        data = signing.loads(raw, salt=_STAFF_SALT, max_age=STAFF_AGE)
    except signing.BadSignature:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("id"), int):
        return None
    from django.contrib.auth import get_user_model

    from .permissions import ROLES

    user = (
        get_user_model()
        .objects.select_related("staff")
        # Only the current roles: an account still marked with the removed
        # EDITOR role is signed out, never promoted.
        .filter(pk=data["id"], is_active=True, staff__role__in=ROLES)
        .first()
    )
    if user is None or not constant_time_compare(str(data.get("session", "")), user.get_session_auth_hash()):
        return None
    return user


# ---------- Customers ----------
def _customer_key(password_hash):
    return salted_hmac("kent.browser.customer-key", password_hash, algorithm="sha256").hexdigest()


def customer_cookie_value(customer_id):
    """The signed customer cookie: the account and a key for its current
    password (so a new password ends the other sessions)."""
    from commerce.models import Customer

    password = Customer.objects.values_list("password", flat=True).get(pk=customer_id)
    return signing.dumps({"id": str(customer_id), "session": _customer_key(password)}, salt=_CUSTOMER_SALT)


def sign_in_customer(response, customer_id):
    return _set(response, CUSTOMER_COOKIE, customer_cookie_value(customer_id), CUSTOMER_AGE, "Lax")


def sign_out_customer(response):
    return _clear(response, CUSTOMER_COOKIE, "Lax")


def customer_from_cookie(request):
    """The id of the active customer named by a valid cookie, or None."""
    raw = request.COOKIES.get(CUSTOMER_COOKIE)
    if not raw:
        return None
    try:
        data = signing.loads(raw, salt=_CUSTOMER_SALT, max_age=CUSTOMER_AGE)
        customer_id = uuid.UUID(data["id"])
    except (signing.BadSignature, ValueError, TypeError, AttributeError, KeyError):
        return None
    from commerce.models import Customer

    password = (
        Customer.objects.filter(pk=customer_id, is_active=True).values_list("password", flat=True).first()
    )
    if password is None or not constant_time_compare(str(data.get("session", "")), _customer_key(password)):
        return None
    return customer_id


def signed_in_customer(response):
    """Sets the customer cookie when a successful reply names the customer
    (sign-in, registration, email confirmation, password reset)."""
    data = getattr(response, "data", None)
    if 200 <= response.status_code < 300 and isinstance(data, dict):
        customer = data.get("customer")
        if isinstance(customer, dict) and customer.get("id"):
            sign_in_customer(response, customer["id"])
    return response


# ---------- Development role preview ----------
def local_request(request):
    host = request.get_host().lower()
    name = host.split("]")[0] + "]" if host.startswith("[") else host.split(":")[0]
    return name in ("localhost", "127.0.0.1", "[::1]")


def preview_allowed(request):
    return bool(settings.DEBUG and local_request(request))


def set_preview(response, role):
    return _set(response, PREVIEW_COOKIE, signing.dumps(role, salt=_PREVIEW_SALT), STAFF_AGE, "Strict")


def end_preview(response):
    return _clear(response, PREVIEW_COOKIE, "Strict")


def preview_role(request):
    from .permissions import ROLES

    if not preview_allowed(request):
        return None
    raw = request.COOKIES.get(PREVIEW_COOKIE)
    if not raw:
        return None
    try:
        role = signing.loads(raw, salt=_PREVIEW_SALT, max_age=STAFF_AGE)
    except signing.BadSignature:
        return None
    return role if role in ROLES else None


# ---------- Requests from this site only ----------
def same_origin(request):
    """True when the browser says the request comes from a page on this host.
    Browsers always send Origin with POST, PUT and DELETE."""
    origin = request.headers.get("Origin", "")
    if not origin or origin == "null":
        return False
    try:
        host = urlsplit(origin).netloc.lower()
    except ValueError:
        return False
    return bool(host) and host == request.get_host().lower()


def sets_customer_cookie(view):
    """For views whose success reply names the signed-in customer."""
    from functools import wraps

    @wraps(view)
    def wrapper(request, *args, **kwargs):
        return signed_in_customer(view(request, *args, **kwargs))

    return wrapper
