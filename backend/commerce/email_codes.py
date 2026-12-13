"""One-time email codes: account verification and password reset.

A code is 6 digits, valid for 15 minutes and for 5 wrong attempts. Only an
HMAC of it (keyed with SECRET_KEY) is stored. Sending a new code replaces the
customer's earlier codes of the same purpose, and a customer can ask for a new
code once a minute and at most 6 times an hour.
"""

import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.utils import timezone
from django.utils.html import escape

from .models import Customer, EmailCode

log = logging.getLogger(__name__)

LIFETIME = timedelta(minutes=15)
MAX_ATTEMPTS = 5
COOLDOWN = timedelta(seconds=60)
HOURLY_LIMIT = 6

# Throwaway inboxes that anyone can read. Accounts need an address the
# customer actually owns.
DISPOSABLE_DOMAINS = frozenset(
    """
    10minutemail.com 10minutemail.net 20minutemail.com dispostable.com
    emailondeck.com fakeinbox.com getairmail.com getnada.com guerrillamail.biz
    guerrillamail.com guerrillamail.de guerrillamail.info guerrillamail.net
    guerrillamail.org guerrillamailblock.com harakirimail.com inboxkitten.com
    maildrop.cc mailinator.com mailinator.net mailnesia.com mailpoof.com
    mintemail.com moakt.com mohmal.com mytemp.email nada.email sharklasers.com
    spam4.me temp-mail.io temp-mail.org tempail.com tempmail.com tempmail.dev
    tempmail.net tempmailo.com tempr.email throwawaymail.com trashmail.com
    trashmail.de yopmail.com yopmail.fr yopmail.net
    """.split()
)


class SendFailed(Exception):
    """The email could not be handed to the mail server."""


def is_disposable(email: str) -> bool:
    domain = email.rpartition("@")[2].lower()
    return any(domain == d or domain.endswith("." + d) for d in DISPOSABLE_DOMAINS)


def _digest(code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), code.encode(), hashlib.sha256).hexdigest()


def wait_seconds(customer: Customer, purpose: str) -> int:
    """Seconds before another code may be sent (0 when one may go now)."""
    now = timezone.now()
    recent = EmailCode.objects.filter(
        customer=customer, purpose=purpose, created_at__gte=now - timedelta(hours=1)
    )
    last = recent.order_by("-created_at").first()
    if last and now - last.created_at < COOLDOWN:
        return int((COOLDOWN - (now - last.created_at)).total_seconds()) + 1
    if recent.count() >= HOURLY_LIMIT:
        oldest = recent.order_by("created_at").first()
        return int((oldest.created_at + timedelta(hours=1) - now).total_seconds()) + 1
    return 0


_COPY = {
    "ar": {
        "verify": ("رمز تأكيد بريدك الإلكتروني", "استخدم هذا الرمز لتأكيد بريدك الإلكتروني وإكمال إنشاء حسابك:"),
        "reset": ("رمز إعادة تعيين كلمة المرور", "استخدم هذا الرمز لاختيار كلمة مرور جديدة لحسابك:"),
        "expires": "ينتهي الرمز خلال 15 دقيقة.",
        "ignore": "إذا لم تطلب هذا الرمز، فتجاهل هذه الرسالة؛ لن يتغير شيء في حسابك.",
        "dir": "rtl",
    },
    "en": {
        "verify": ("Your email confirmation code", "Use this code to confirm your email and finish creating your account:"),
        "reset": ("Your password reset code", "Use this code to choose a new password for your account:"),
        "expires": "The code expires in 15 minutes.",
        "ignore": "If you didn't ask for this code, ignore this email; nothing changes in your account.",
        "dir": "ltr",
    },
}


def _message(customer: Customer, purpose: str, code: str, locale: str) -> EmailMultiAlternatives:
    c = _COPY["en" if locale == "en" else "ar"]
    subject, lead = c[purpose]
    greeting = f"{customer.first_name}،" if c["dir"] == "rtl" and customer.first_name else (
        f"{customer.first_name}," if customer.first_name else ""
    )
    text = "\n\n".join(p for p in [greeting, lead, code, c["expires"], c["ignore"], "Kent Fine Touch"] if p)
    html = f"""<div dir="{c['dir']}" style="font-family:Tahoma,Arial,sans-serif;color:#211c17;max-width:480px;margin:auto;padding:24px">
<p style="font-size:18px;font-weight:bold;margin:0 0 16px">Kent Fine Touch</p>
{f'<p>{escape(greeting)}</p>' if greeting else ''}
<p>{escape(lead)}</p>
<p dir="ltr" style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#f6efe5;border-radius:10px;padding:14px;text-align:center;margin:20px 0">{code}</p>
<p style="color:#6e655a">{escape(c['expires'])}</p>
<p style="color:#6e655a;font-size:13px">{escape(c['ignore'])}</p>
</div>"""
    message = EmailMultiAlternatives(
        subject=f"{subject} – Kent Fine Touch", body=text, to=[customer.email]
    )
    message.attach_alternative(html, "text/html")
    return message


def send_code(customer: Customer, purpose: str, locale: str = "ar") -> None:
    """Create a new code (replacing earlier ones) and email it. Raises SendFailed."""
    code = f"{secrets.randbelow(1_000_000):06d}"
    with transaction.atomic():
        EmailCode.objects.filter(customer=customer, purpose=purpose, used_at__isnull=True).update(
            used_at=timezone.now()
        )
        record = EmailCode.objects.create(
            customer=customer, purpose=purpose, code_hash=_digest(code),
            expires_at=timezone.now() + LIFETIME,
        )
    try:
        _message(customer, purpose, code, locale).send(fail_silently=False)
    except Exception as e:  # SMTP refusals, timeouts, bad credentials
        log.warning("Could not send the %s code: %s", purpose, type(e).__name__)
        record.delete()  # an unsent code must not count against the limits
        raise SendFailed from e


def check_code(customer: Customer, purpose: str, code: str) -> str:
    """Use the customer's current code. Returns "ok", "invalid", "expired" or "attempts"."""
    with transaction.atomic():
        record = (
            EmailCode.objects.select_for_update()
            .filter(customer=customer, purpose=purpose, used_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if record is None:
            return "expired"
        if record.expires_at <= timezone.now():
            return "expired"
        if record.attempts >= MAX_ATTEMPTS:
            return "attempts"
        # Accept Arabic-Indic digits typed on an Arabic keyboard.
        code = "".join(str(int(ch)) for ch in str(code) if ch.isdecimal())
        if not hmac.compare_digest(record.code_hash, _digest(code)):
            record.attempts += 1
            record.save(update_fields=["attempts"])
            return "attempts" if record.attempts >= MAX_ATTEMPTS else "invalid"
        record.used_at = timezone.now()
        record.save(update_fields=["used_at"])
        return "ok"
