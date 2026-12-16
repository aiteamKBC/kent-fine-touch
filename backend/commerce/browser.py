"""Customer sign-in steps the browser takes directly: signing out, and the
Google sign-in redirects. The views that check passwords and codes are in
commerce/api.py; on success they set the customer cookie themselves.

Google sends the customer back to ``/api/account/google/callback``: the
address registered in Google Cloud, so it is kept unchanged.
"""

import base64
import hashlib
import secrets
from urllib.parse import quote

from django.core import signing
from django.http import HttpResponseRedirect
from django.utils.crypto import constant_time_compare
from django.views.decorators.http import require_GET
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent import browser_session as sessions

from . import google
from .models import Customer
from .api import google_complete_reply, google_identity_result, google_pending_reply

GOOGLE_PATH = "/api/account/google"
FLOW_COOKIE = "kent-google-flow"
PENDING_COOKIE = "kent-google-pending"
FLOW_AGE = 10 * 60
PENDING_AGE = 15 * 60
_FLOW_SALT = "kent.browser.google-flow"
# Where a customer may be sent after signing in.
SAFE_NEXT = ("checkout", "account", "account/orders")


def safe_next(value):
    return value if value in SAFE_NEXT else ""


def _set(response, name, value, max_age):
    response.set_cookie(
        name, value, max_age=max_age, path=GOOGLE_PATH, secure=sessions._secure(),
        httponly=True, samesite="Lax",
    )


def _clear(response, name):
    response.delete_cookie(name, path=GOOGLE_PATH, samesite="Lax")


@api_view(["POST"])
@permission_classes([AllowAny])
def logout(request):
    return sessions.sign_out_customer(Response({"ok": True}))


@require_GET
def google_start(request):
    """The "Continue with Google" link: remembers this attempt in a short
    cookie (state, PKCE verifier, nonce) and sends the browser to Google."""
    if not google.configured():
        return HttpResponseRedirect("/ar/login?google=not_configured")
    state, verifier, nonce = (secrets.token_urlsafe(32) for _ in range(3))
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    redirect_uri = request.build_absolute_uri(f"{GOOGLE_PATH}/callback")
    response = HttpResponseRedirect(google.authorization_url(redirect_uri, state, challenge, nonce))
    flow = {"state": state, "verifier": verifier, "nonce": nonce, "next": safe_next(request.GET.get("next", ""))}
    _set(response, FLOW_COOKIE, signing.dumps(flow, salt=_FLOW_SALT), FLOW_AGE)
    return response


@require_GET
def google_callback(request):
    """Google sends the customer back here. Signed in: to their account (or
    checkout). A new account, or one never confirmed: to the password step."""
    try:
        flow = signing.loads(request.COOKIES.get(FLOW_COOKIE, ""), salt=_FLOW_SALT, max_age=FLOW_AGE)
    except signing.BadSignature:
        flow = None

    def done(url):
        response = HttpResponseRedirect(url)
        _clear(response, FLOW_COOKIE)
        return response

    if not isinstance(flow, dict) or not constant_time_compare(request.GET.get("state", ""), flow.get("state", "")):
        return done("/ar/login?google=expired")
    code = request.GET.get("code", "")
    if request.GET.get("error") or not code:
        return done("/ar/login?google=cancelled")
    if not google.configured():
        return done("/ar/login?google=not_configured")
    after = safe_next(flow.get("next", ""))
    kind, value = google_identity_result(
        code[:2048], flow["verifier"], request.build_absolute_uri(f"{GOOGLE_PATH}/callback"), flow["nonce"],
    )
    if kind == "signed_in":
        return sessions.sign_in_customer(done(f"/ar/{after or 'account'}"), value.id)
    if kind == "password":
        response = done("/ar/register?google=complete" + (f"&next={quote(after, safe='/')}" if after else ""))
        _set(response, PENDING_COOKIE, value, PENDING_AGE)
        return response
    return done(f"/ar/login?google={quote(value)}")


@api_view(["GET"])
@permission_classes([AllowAny])
def google_pending(request):
    """The Google account waiting for a password (name and email to show)."""
    return google_pending_reply(request.COOKIES.get(PENDING_COOKIE, ""))


@api_view(["POST"])
@permission_classes([AllowAny])
def google_complete(request):
    """Chooses the password; the customer is then signed in."""
    data = request.data if isinstance(request.data, dict) else {}
    fields = {key: data.get(key) for key in ("password", "firstName", "lastName")}
    response = google_complete_reply(request.COOKIES.get(PENDING_COOKIE, ""), fields)
    if 200 <= response.status_code < 300:
        sessions.signed_in_customer(response)
        _clear(response, PENDING_COOKIE)
    return response


@api_view(["GET"])
@permission_classes([AllowAny])
def session(request):
    """Whether this browser has an active customer signed in. Always 200, so
    pages can ask without an error in the browser console."""
    customer = sessions.customer_from_cookie(request)
    active = bool(customer) and Customer.objects.filter(pk=customer, is_active=True).exists()
    response = Response({"signedIn": active})
    response["Cache-Control"] = "no-store"
    return response
