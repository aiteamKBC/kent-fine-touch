"""Sign in with Google: OpenID Connect, authorization code flow with PKCE.

The storefront server sends the visitor to Google and receives the code; this
module exchanges it for an ID token over TLS, directly with Google's token
endpoint (OpenID Connect Core 3.1.3.7 lets a client that received the token
this way rely on TLS instead of checking its signature), then checks the
issuer, audience, expiry and nonce. No third-party library is needed.

Every store account has a password, so a Google sign-in that does not match a
linked account ends in a short password step ("pending" below).
"""

import base64
import json
import time
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core import signing

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = {"https://accounts.google.com", "accounts.google.com"}
PENDING_SALT = "kent.customers.google-pending"
PENDING_MAX_AGE = 15 * 60


class GoogleError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def configured():
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def authorization_url(redirect_uri, state, challenge, nonce):
    return AUTH_URL + "?" + urllib.parse.urlencode({
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    })


def post_token(fields):
    """POST to Google's token endpoint; replaced in tests."""
    request = urllib.request.Request(
        TOKEN_URL,
        data=urllib.parse.urlencode(fields).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        raise GoogleError("google_failed") from e


def _payload(id_token):
    try:
        part = id_token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
    except (AttributeError, IndexError, ValueError) as e:
        raise GoogleError("google_failed") from e


def identity(code, verifier, redirect_uri, nonce):
    """Exchanges the code; returns the verified Google identity."""
    answer = post_token({
        "code": code,
        "client_id": settings.GOOGLE_CLIENT_ID,
        "client_secret": settings.GOOGLE_CLIENT_SECRET,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
        "code_verifier": verifier,
    })
    claims = _payload(answer.get("id_token") if isinstance(answer, dict) else None)
    if not (
        claims.get("iss") in ISSUERS
        and claims.get("aud") == settings.GOOGLE_CLIENT_ID
        and isinstance(claims.get("exp"), (int, float)) and claims["exp"] > time.time()
        and claims.get("nonce") == nonce
        and isinstance(claims.get("sub"), str) and claims["sub"]
    ):
        raise GoogleError("google_failed")
    email = claims.get("email")
    if not isinstance(email, str) or not email or claims.get("email_verified") is not True:
        raise GoogleError("unverified")
    return {
        "sub": claims["sub"],
        "email": email.strip().lower(),
        "firstName": str(claims.get("given_name") or claims.get("name") or "")[:150],
        "lastName": str(claims.get("family_name") or "")[:150],
    }


# Signed with the service secret (stable across restarts, unlike the generated
# development SECRET_KEY), salted for this use only.
def _key():
    return settings.KENT_SERVICE_TOKEN or settings.SECRET_KEY


def pending_token(person, customer_id=None):
    return signing.dumps({**person, "customer": customer_id}, key=_key(), salt=PENDING_SALT)


def read_pending(token):
    try:
        return signing.loads(str(token), key=_key(), salt=PENDING_SALT, max_age=PENDING_MAX_AGE)
    except signing.BadSignature as e:  # includes SignatureExpired
        raise GoogleError("expired") from e
