"""Per-address limits on the doors people can hammer: sign-in, sign-up,
password reset, codes, staff invitations and the contact form.

The account lock (5 wrong passwords) protects one account; these limits stop
one address from trying many accounts, or from locking someone else out over
and over. Counts live in the database (accounts.RequestCount) so all server
processes share them. The address is REMOTE_ADDR: OpenLiteSpeed runs Django
directly (LSAPI), so it is the visitor's own address.
"""

import random
from datetime import timedelta

from django.conf import settings
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import F
from django.http import JsonResponse
from django.utils import timezone

MINUTE = 60
HOUR = 60 * MINUTE

LOCKED = {
    "error": "Too many attempts. Try again in 15 minutes. / محاولات كثيرة. حاول بعد 15 دقيقة.",
    "code": "locked",
}

# POST path -> (scope, allowed requests, window in seconds, reply when over).
LIMITS = {
    "/api/staff/login": ("staff-login", 30, 15 * MINUTE, LOCKED),
    "/api/account/login": ("login", 30, 15 * MINUTE, LOCKED),
    "/api/account/register": ("register", 20, HOUR, LOCKED),
    "/api/account/password/forgot": ("forgot", 20, HOUR, LOCKED),
    "/api/account/password/reset": ("reset", 30, 15 * MINUTE, LOCKED),
    "/api/account/verify": ("verify", 30, 15 * MINUTE, LOCKED),
    "/api/account/verify/resend": ("resend", 20, HOUR, LOCKED),
    "/api/account/google/complete": ("google", 30, 15 * MINUTE, LOCKED),
    # Guest orders need no account, so they are limited per address too.
    "/api/checkout/guest": ("guest-checkout", 5, HOUR, {
        "error": "Too many orders from this connection. Try again later or sign in. / "
                 "طلبات كثيرة من هذا الاتصال. حاول لاحقًا أو سجّل الدخول.",
        "code": "too_many_orders",
    }),
    # Orders from accounts: accounts are free to make, so they are limited too.
    "/api/checkout": ("checkout", 5, HOUR, {
        "error": "Too many orders from this connection. Try again later. / "
                 "طلبات كثيرة من هذا الاتصال. حاول لاحقًا.",
        "code": "order_limit",
    }),
    # The contact form shows its own message for this reply.
    "/api/contact": ("contact", 10, HOUR, {"error": "too_many"}),
}
INVITATION = ("invitation", 30, 15 * MINUTE, LOCKED)


def limit_for(path):
    if path in LIMITS:
        return LIMITS[path]
    if path.startswith("/api/staff/invite/"):
        return INVITATION
    admin_login = "/" + settings.KENT_ADMIN_PATH.strip("/") + "/login/"
    if path == admin_login:
        return ("admin-login", 30, 15 * MINUTE, LOCKED)
    return None


def hit(scope, address, window):
    """Counts one request; returns the count in the current window."""
    now = timezone.now()
    slot = int(now.timestamp() // window)
    key = f"{scope}:{address}:{slot}"[:200]
    from accounts.models import RequestCount

    rows = RequestCount.objects.filter(key=key)
    if not rows.update(count=F("count") + 1):
        try:
            with transaction.atomic():
                RequestCount.objects.create(key=key, count=1, expires_at=now + timedelta(seconds=window))
        except IntegrityError:
            # Another request created it at the same moment.
            rows.update(count=F("count") + 1)
    if random.random() < 0.02:
        RequestCount.objects.filter(expires_at__lt=now).delete()
    return rows.values_list("count", flat=True).first() or 1


class RateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method == "POST" and settings.KENT_RATE_LIMITS:
            rule = limit_for(request.path)
            if rule:
                scope, allowed, window, reply = rule
                address = request.META.get("REMOTE_ADDR") or "unknown"
                try:
                    count = hit(scope, address, window)
                except DatabaseError:
                    # The counter table is missing (code deployed before
                    # migrate) or unreachable: never block sign-in for that.
                    count = 0
                if count > allowed:
                    return JsonResponse(reply, status=429, json_dumps_params={"ensure_ascii": False})
        return self.get_response(request)
