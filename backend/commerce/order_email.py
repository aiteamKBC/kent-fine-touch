"""The order confirmation email: number, products, total and a link to the
order (a guest's private link, or the order in the customer's account).

Sent after the order is saved, only when an email account is set
(EMAIL_HOST) or a test backend is in use. A failure is logged and never
undoes or blocks the order.
"""

import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape

log = logging.getLogger(__name__)

PAYMENT = {
    "cod": ("الدفع عند الاستلام", "Cash on delivery"),
    "wallet": ("المحافظ الإلكترونية", "Mobile wallet"),
    "paymob_card": ("بطاقة بنكية", "Card"),
}


def can_send() -> bool:
    backend = settings.EMAIL_BACKEND
    return bool(settings.EMAIL_HOST) or "smtp" not in backend


def money(value, ar):
    amount = f"{value:,.0f}"
    return f"{amount} ج.م" if ar else f"EGP {amount}"


def site_origin(request) -> str:
    configured = (getattr(settings, "KENT_SITE_URL", "") or "").strip().rstrip("/")
    return configured or request.build_absolute_uri("/").rstrip("/")


def order_link(order, request, locale, guest_key="") -> str:
    origin = site_origin(request)
    if guest_key:
        return f"{origin}/{locale}/order-confirmation?number={order.number}&key={guest_key}"
    # The account's order page (sign-in first when signed out).
    return f"{origin}/{locale}/order-confirmation?number={order.number}"


def send_order_confirmation(order, request, locale="ar", guest_key=""):
    email = (order.contact or {}).get("email") or ""
    if not email or not can_send():
        return False
    ar = locale != "en"
    lang = "ar" if ar else "en"
    link = order_link(order, request, lang, guest_key)
    name = (order.contact or {}).get("name") or ""
    items = list(order.items.all())
    subject = (
        f"تم استلام طلبك رقم {order.number} — Kent Fine Touch" if ar
        else f"We received your order #{order.number} — Kent Fine Touch"
    )
    payment = PAYMENT.get(order.payment_method, (order.payment_method, order.payment_method))[0 if ar else 1]
    lines_text = "\n".join(
        f"- {(i.title_ar if ar else i.title_en or i.title_ar)} × {i.quantity}: {money(i.line_total, ar)}" for i in items
    )
    if ar:
        greeting = f"مرحبًا {name}،" if name else "مرحبًا،"
        intro = f"شكرًا لطلبك من كِنت فاين تاتش. رقم طلبك: {order.number}."
        follow = "تابع حالة طلبك من هذا الرابط:"
        account = (
            "لمتابعة طلباتك من الموقع، أنشئ حسابًا أو ادخل بحساب Google بالبريد نفسه."
            if guest_key else ""
        )
        total = f"الإجمالي: {money(order.total, ar)} ({payment})"
        help_ = "لأي استفسار، رد على هذه الرسالة أو تواصل معنا عبر واتساب."
    else:
        greeting = f"Hello {name}," if name else "Hello,"
        intro = f"Thank you for your order from Kent Fine Touch. Your order number: {order.number}."
        follow = "Follow your order here:"
        account = (
            "To follow your orders on the site, create an account or continue with Google using this email."
            if guest_key else ""
        )
        total = f"Total: {money(order.total, ar)} ({payment})"
        help_ = "For any question, reply to this email or contact us on WhatsApp."
    text = "\n\n".join(p for p in [greeting, intro, lines_text, total, f"{follow}\n{link}", account, help_] if p)
    direction = "rtl" if ar else "ltr"
    rows = "".join(
        f"<tr><td style='padding:6px 0'>{escape(i.title_ar if ar else i.title_en or i.title_ar)} × {i.quantity}</td>"
        f"<td style='padding:6px 0;text-align:end;white-space:nowrap'>{escape(money(i.line_total, ar))}</td></tr>"
        for i in items
    )
    html = (
        f"<div dir='{direction}' style='font-family:Tahoma,Arial,sans-serif;color:#2f2219;max-width:560px;margin:auto'>"
        f"<p>{escape(greeting)}</p><p>{escape(intro)}</p>"
        f"<table style='width:100%;border-collapse:collapse;border-top:1px solid #e6dccf'>{rows}</table>"
        f"<p style='font-weight:bold'>{escape(total)}</p>"
        f"<p>{escape(follow)}<br><a href='{escape(link)}' style='color:#68452f'>{escape(link)}</a></p>"
        + (f"<p>{escape(account)}</p>" if account else "")
        + f"<p style='color:#6b5a4c'>{escape(help_)}</p></div>"
    )
    message = EmailMultiAlternatives(subject, text, settings.DEFAULT_FROM_EMAIL, [email])
    message.attach_alternative(html, "text/html")
    try:
        message.send()
    except Exception:  # noqa: BLE001 - the order is placed whatever happens here
        log.exception("Order confirmation email for #%s could not be sent", order.number)
        return False
    return True
