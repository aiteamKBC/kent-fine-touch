"""Customer accounts, checkout and staff order management."""

from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, F, Max, Prefetch, Q, Sum
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from catalog.records import iso, number
from kent import browser_session as sessions
from kent.permissions import IsCustomer, require

from django.conf import settings

from . import google, paymob
from .contact import address_values, optional_mobile, registration_email
from .email_codes import SendFailed, check_code, is_disposable, send_code, wait_seconds
from .models import Address, Customer, EmailCode, Order, OrderItem
from .paymob_gateway import CARD_METHOD
from .services import (
    CUSTOMER_HIDDEN, CheckoutError, cancelled_by, change_status, customer_order_actions, delete_customer,
    archive_order, archived_order_ids, delete_order_from_staff_list, is_archived,
    manage_customer_order, mark_paid, orders_in_staff_list,
    payment_methods, place_order, set_customer_password, claim_guest_orders, guest_order, guest_key_for,
)
from .order_email import send_order_confirmation

LOCK_AFTER = 5
LOCK_FOR = timedelta(minutes=15)
COUNTED = ~Q(orders__status__in=["cancelled", "returned", Order.Status.AWAITING_PAYMENT])


def error(message, code, http, **extra):
    return Response({"error": message, "code": code, **extra}, status=http)


def checkout_error(e: CheckoutError):
    return error(e.message, e.code, e.status, **e.extra)


def text(data, key, limit=150):
    value = data.get(key, "")
    return value.strip()[:limit] if isinstance(value, str) else ""


# ---------- Representations ----------
def customer_dto(c: Customer):
    return {
        "id": str(c.id),
        "email": c.email or "",
        "firstName": c.first_name,
        "lastName": c.last_name,
        "phone": c.phone,
        "emailVerified": c.email_verified,
        "createdAt": iso(c.created_at),
    }


def address_dto(a: Address):
    return {
        "id": a.id, "name": a.name, "phone": a.phone, "line1": a.line1, "line2": a.line2,
        "city": a.city, "governorate": a.governorate, "country": a.country,
        "isDefault": a.is_default,
    }


def item_dto(i: OrderItem):
    return {
        "id": i.id, "productId": i.product_id, "variantId": i.variant_id,
        "title": {"ar": i.title_ar, "en": i.title_en}, "options": i.options, "sku": i.sku,
        "quantity": i.quantity, "unitPrice": number(i.unit_price),
        "customization": i.customization, "customizationCharge": number(i.customization_charge),
        "lineTotal": number(i.line_total),
        # The product's price today: units added to the order cost this
        # (amend_order_items). Only when the variant was loaded with the item.
        "currentPrice": number(i.variant.price)
        if i.variant_id and OrderItem.variant.is_cached(i) and i.variant else None,
    }


def order_dto(o: Order, *, staff=False):
    data = {
        "number": o.number, "status": o.status, "paymentStatus": o.payment_status,
        "paymentMethod": o.payment_method, "currency": o.currency,
        "subtotal": number(o.subtotal), "customizationTotal": number(o.customization_total),
        "total": number(o.total),
        "shippingAddress": o.shipping_address, "notes": o.notes, "placedAt": iso(o.placed_at),
        "items": [item_dto(i) for i in o.items.all()],
        "source": o.source, "version": o.updated_at.isoformat(),
        "cancelledBy": cancelled_by(o),
    }
    if o.payment_method == CARD_METHOD and o.status == Order.Status.AWAITING_PAYMENT:
        can_pay = o.paymob_checkout.expires_at > timezone.now()
        data["paymobState"] = (
            "expired" if not can_pay else "failed"
            if any(p.status == "failed" for p in o.payments.all()) else "pending"
        )
    if staff:
        data["contact"] = o.contact
        data["archived"] = is_archived(o)
        data["customerId"] = str(o.customer_id) if o.customer_id else None
        data["events"] = [
            {"kind": e.kind, "before": e.before, "after": e.after, "note": e.note,
             "actor": e.actor, "role": e.role, "at": iso(e.created_at)}
            for e in o.events.all()
        ]
        data["payments"] = [
            {"kind": p.kind, "status": p.status, "method": p.method,
             "amount": number(p.amount), "reference": p.reference, "at": iso(p.created_at)}
            for p in sorted(o.payments.all(), key=lambda p: (p.created_at, p.pk))
        ]
    else:
        data["selfService"] = customer_order_actions(o)
    return data


def orders_queryset():
    """Orders with what order_dto shows, in a fixed number of queries. The
    Paymob table is read only for an order awaiting card payment."""
    return Order.objects.prefetch_related(
        Prefetch("items", queryset=OrderItem.objects.select_related("variant").order_by("pk")), "events", "payments",
    )


def current_customer(request):
    customer = Customer.objects.filter(pk=request.user.customer_id, is_active=True).first()
    return customer


# ---------- Public ----------
@api_view(["GET"])
@permission_classes([AllowAny])
def checkout_options(request):
    return Response(
        {
            "paymentMethods": payment_methods(),
            # False until an email account is set: guests are told to keep
            # their order link instead of being promised an email.
            "emailOn": settings.KENT_EMAIL_CODES,
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@sessions.sets_customer_cookie
def register(request):
    data = request.data if isinstance(request.data, dict) else {}
    email = registration_email(data.get("email"))
    phone = optional_mobile(data.get("phone"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    first, last = text(data, "firstName"), text(data, "lastName")
    errors = {}
    if email is None or is_disposable(email):
        errors["email"] = "invalid"
    elif not known_provider(email):
        errors["email"] = "provider"
    if phone is None:
        errors["phone"] = "invalid"
    if not first:
        errors["firstName"] = "required"
    try:
        validate_password(password, user=Customer(email=email, first_name=first))
    except DjangoValidationError as e:
        errors["password"] = [m for m in e.messages]
    if errors:
        return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400, fields=errors)
    existing = Customer.objects.filter(email__iexact=email).first()
    # A confirmed account is taken. An unconfirmed one was never proven to
    # belong to anyone, so registering again replaces its details: nobody can
    # hold an email they do not own by registering it first. An account that
    # was already used (signed in, ordered, saved an address) is taken too,
    # even unconfirmed: accounts made while codes were off are never handed
    # to whoever registers the same email once codes are on.
    in_use = existing and (
        existing.last_login_at or existing.orders.exists() or existing.addresses.exists()
    )
    if existing and existing.password and (
        existing.email_verified or in_use or not settings.KENT_EMAIL_CODES
    ):
        return error("An account with this email already exists / يوجد حساب بهذا البريد", "exists", 409)
    customer = existing or Customer(email=email, source="store")
    customer.first_name, customer.last_name = first, last
    customer.phone = phone
    customer.password = make_password(password)
    if auto_verified(email) or not settings.KENT_EMAIL_CODES:
        # No email account yet: signed in straight away (not confirmed).
        customer.email_verified = customer.email_verified or auto_verified(email)
        customer.last_login_at = timezone.now()
        customer.save()
        return Response({"customer": customer_dto(customer)}, status=201)
    customer.save()
    if wait_seconds(customer, EmailCode.Purpose.VERIFY):
        # Registered again within the limits: the code already sent still works.
        return verification_needed(customer, status=202)
    return send_verification(customer, request_locale(data), status=202)


@api_view(["POST"])
@permission_classes([AllowAny])
@sessions.sets_customer_cookie
def login(request):
    data = request.data if isinstance(request.data, dict) else {}
    email = text(data, "email", 254).lower()
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    denied = error("Incorrect email or password / البريد أو كلمة المرور غير صحيحة", "credentials", 401)
    customer = Customer.objects.filter(email__iexact=email, is_active=True).exclude(password="").first()
    if not customer:
        # Same work as a real check, so timing does not reveal accounts.
        check_password(password, make_password("timing-equaliser"))
        return denied
    now = timezone.now()
    if customer.locked_until and customer.locked_until > now:
        return error(
            "Too many attempts. Try again in 15 minutes. / محاولات كثيرة. حاول بعد 15 دقيقة.",
            "locked", 429,
        )
    if not check_password(password, customer.password):
        # Counted in the database, as for staff, so wrong passwords sent at
        # the same time all count and the lock cannot be outrun.
        rows = Customer.objects.filter(pk=customer.pk)
        rows.update(failed_logins=F("failed_logins") + 1)
        rows.filter(failed_logins__gte=LOCK_AFTER).update(failed_logins=0, locked_until=now + LOCK_FOR)
        return denied
    customer.failed_logins = 0
    customer.locked_until = None
    if settings.KENT_EMAIL_CODES and not customer.email_verified and not auto_verified(customer.email):
        # The right password, but the email was never confirmed: send a code
        # (unless one went out a moment ago) and ask for it.
        customer.save(update_fields=["failed_logins", "locked_until"])
        if wait_seconds(customer, EmailCode.Purpose.VERIFY):
            return verification_needed(customer, status=403)
        return send_verification(customer, request_locale(data), status=403)
    customer.last_login_at = now
    customer.save(update_fields=["failed_logins", "locked_until", "last_login_at"])
    # Bought as a guest with this (confirmed) email since: the orders join.
    claim_guest_orders(customer)
    return Response({"customer": customer_dto(customer)})


# ---------- Email codes: confirming an account, resetting a password ----------
def known_provider(email):
    domain = email.rsplit("@", 1)[-1].lower()
    return domain in settings.KENT_EMAIL_DOMAINS or domain in settings.KENT_EXTRA_EMAIL_DOMAINS


def codes_off():
    """While no email account is set, the code steps answer "unavailable"."""
    if settings.KENT_EMAIL_CODES:
        return None
    return error(
        "Email codes are not available yet / الرموز عبر البريد غير متاحة حاليًا",
        "unavailable", 503,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def email_codes_status(request):
    return Response({"enabled": settings.KENT_EMAIL_CODES})


def auto_verified(email):
    """Isolated browser tests only: addresses at this domain need no code.

    Read only when DEBUG is on (settings refuse it otherwise); example.com
    can never receive mail, so no real customer is affected.
    """
    domain = settings.KENT_TEST_AUTOVERIFY_DOMAIN
    return bool(domain) and (email or "").lower().endswith("@" + domain)


def request_locale(data):
    return "en" if data.get("locale") == "en" else "ar"


def verification_needed(customer, status):
    return Response(
        {
            "error": "Confirm your email first / أكّد بريدك الإلكتروني أولًا",
            "code": "unverified",
            "verification": {
                "email": customer.email,
                "wait": wait_seconds(customer, EmailCode.Purpose.VERIFY),
            },
        },
        status=status,
    )


def send_verification(customer, locale, status):
    try:
        send_code(customer, EmailCode.Purpose.VERIFY, locale)
    except SendFailed:
        return error(
            "We could not send the code. Try again shortly. / تعذّر إرسال الرمز. حاول مرة أخرى بعد قليل.",
            "send_failed", 503, verification={"email": customer.email, "wait": 0},
        )
    return verification_needed(customer, status)


CODE_ERRORS = {
    "invalid": ("The code is not correct / الرمز غير صحيح", 400),
    "expired": ("The code has expired. Ask for a new one. / انتهت صلاحية الرمز. اطلب رمزًا جديدًا.", 400),
    "attempts": ("Too many wrong attempts. Ask for a new code. / محاولات خاطئة كثيرة. اطلب رمزًا جديدًا.", 400),
}


def code_customer(data):
    email = text(data, "email", 254).lower()
    return Customer.objects.filter(email__iexact=email, is_active=True).exclude(password="").first()


@api_view(["POST"])
@permission_classes([AllowAny])
@sessions.sets_customer_cookie
def verify_email(request):
    """Check the emailed code; a confirmed account is signed in.

    The password chosen when registering comes with the code. Anyone can
    register an unconfirmed address again and replace its password, so the
    one that counts is the one sent by whoever can read the inbox.
    """
    if off := codes_off():
        return off
    data = request.data if isinstance(request.data, dict) else {}
    customer = code_customer(data)
    if customer is None:
        return error(*CODE_ERRORS["expired"][:1], "expired", 400)
    if customer.email_verified:
        return error("This email is already confirmed. Sign in. / هذا البريد مؤكَّد بالفعل. سجّل الدخول.", "verified", 409)
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    try:
        validate_password(password, user=customer)
    except DjangoValidationError as e:
        return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid_password", 400,
                     fields={"password": list(e.messages)})
    result = check_code(customer, EmailCode.Purpose.VERIFY, data.get("code", ""))
    if result != "ok":
        message, http = CODE_ERRORS[result]
        return error(message, result, http)
    fields = ["email_verified", "failed_logins", "locked_until", "last_login_at"]
    if not check_password(password, customer.password):
        # Someone else registered this address in between: their password and
        # phone number do not stay on the account.
        customer.password = make_password(password)
        customer.phone = ""
        fields += ["password", "phone"]
    customer.email_verified = True
    customer.failed_logins = 0
    customer.locked_until = None
    customer.last_login_at = timezone.now()
    customer.save(update_fields=fields)
    claim_guest_orders(customer)
    return Response({"customer": customer_dto(customer)})


def too_soon(wait):
    return error(
        f"Please wait {wait} seconds before asking again. / انتظر {wait} ثانية قبل طلب رمز جديد.",
        "wait", 429, wait=wait,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def resend_verification(request):
    if off := codes_off():
        return off
    data = request.data if isinstance(request.data, dict) else {}
    customer = code_customer(data)
    # The same answer whether or not the account exists.
    if customer is None or customer.email_verified:
        return Response({"sent": True, "wait": 60})
    if wait := wait_seconds(customer, EmailCode.Purpose.VERIFY):
        return too_soon(wait)
    response = send_verification(customer, request_locale(data), status=200)
    if response.status_code != 200:
        return response
    return Response({"sent": True, "wait": 60})


@api_view(["POST"])
@permission_classes([AllowAny])
def forgot_password(request):
    """Email a reset code. The answer never reveals whether the account exists."""
    if off := codes_off():
        return off
    data = request.data if isinstance(request.data, dict) else {}
    email = registration_email(data.get("email"))
    if email is None:
        return error("Enter a valid email / أدخل بريدًا إلكترونيًا صحيحًا", "invalid", 400, fields={"email": "invalid"})
    customer = code_customer({"email": email})
    if customer is not None:
        if wait := wait_seconds(customer, EmailCode.Purpose.RESET):
            return too_soon(wait)
        try:
            send_code(customer, EmailCode.Purpose.RESET, request_locale(data))
        except SendFailed:
            return error(
                "We could not send the code. Try again shortly. / تعذّر إرسال الرمز. حاول مرة أخرى بعد قليل.",
                "send_failed", 503,
            )
    return Response({"sent": True, "wait": 60})


@api_view(["POST"])
@permission_classes([AllowAny])
@sessions.sets_customer_cookie
def reset_password(request):
    """Check the reset code and set the new password; the customer is signed in."""
    if off := codes_off():
        return off
    data = request.data if isinstance(request.data, dict) else {}
    customer = code_customer(data)
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    if customer is None:
        return error(*CODE_ERRORS["expired"][:1], "expired", 400)
    try:
        validate_password(password, user=customer)
    except DjangoValidationError as e:
        return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid", 400,
                     fields={"password": list(e.messages)})
    result = check_code(customer, EmailCode.Purpose.RESET, data.get("code", ""))
    if result != "ok":
        message, http = CODE_ERRORS[result]
        return error(message, result, http)
    customer.password = make_password(password)
    customer.email_verified = True  # the code reached this inbox
    customer.failed_logins = 0
    customer.locked_until = None
    customer.last_login_at = timezone.now()
    customer.save(update_fields=["password", "email_verified", "failed_logins", "locked_until", "last_login_at"])
    claim_guest_orders(customer)
    return Response({"customer": customer_dto(customer)})


# ---------- Sign in with Google ----------
# Every store account has a password. Google signs in an account already
# linked to that Google account, or one whose email is verified; any other
# case (a new customer, or an account whose email was never verified) ends in
# a password step, so nobody can take over an account by registering an email
# first. Customers imported from Shopify are not involved: none exist.
def mark_google_sign_in(customer):
    customer.failed_logins = 0
    customer.locked_until = None
    customer.last_login_at = timezone.now()
    customer.save()
    claim_guest_orders(customer)  # Google has confirmed this email
    return customer


def google_signed_in(customer, http=200):
    return Response({"status": "signed_in", "customer": customer_dto(mark_google_sign_in(customer))}, status=http)


def google_error(code):
    messages = {
        "not_configured": ("Google sign-in is not set up / الدخول بحساب Google غير مُعد", 404),
        "google_failed": ("Google sign-in failed. Try again. / تعذر الدخول بحساب Google. حاول مرة أخرى.", 400),
        "unverified": ("Your Google email is not verified / بريد Google غير مؤكد", 400),
        "expired": ("This step expired. Start again. / انتهت المهلة. ابدأ من جديد.", 400),
        "inactive": ("This account is deactivated / هذا الحساب موقوف", 403),
        "linked_other": ("This email is linked to another Google account / هذا البريد مرتبط بحساب Google آخر", 409),
    }
    message, http = messages[code]
    return error(message, code, http)


@api_view(["GET"])
@permission_classes([AllowAny])
def google_status(request):
    return Response({"configured": google.configured()})


def google_identity_result(code, verifier, redirect_uri, nonce):
    """After Google's redirect: ("signed_in", customer), ("password", pending
    token) when a password must be chosen first, or ("error", code)."""
    try:
        person = google.identity(code, verifier, redirect_uri, nonce)
    except google.GoogleError as e:
        return "error", e.code
    linked = Customer.objects.filter(google_sub=person["sub"]).first()
    if linked:
        return ("signed_in", mark_google_sign_in(linked)) if linked.is_active else ("error", "inactive")
    existing = Customer.objects.filter(email__iexact=person["email"]).first()
    if existing:
        if not existing.is_active:
            return "error", "inactive"
        if existing.google_sub:
            return "error", "linked_other"
        if existing.password and existing.email_verified:
            existing.google_sub = person["sub"]
            return "signed_in", mark_google_sign_in(existing)
    return "password", google.pending_token(person, str(existing.id) if existing else None)


def google_pending_reply(token):
    try:
        person = google.read_pending(token)
    except google.GoogleError as e:
        return google_error(e.code)
    return Response({
        "email": person["email"], "firstName": person["firstName"],
        "lastName": person["lastName"], "existing": bool(person["customer"]),
    })


def google_complete_reply(token, data):
    try:
        person = google.read_pending(token)
    except google.GoogleError as e:
        return google_error(e.code)
    if Customer.objects.filter(google_sub=person["sub"]).exists():
        return google_error("expired")
    if person["customer"]:
        customer = Customer.objects.filter(id=person["customer"]).first()
        if not customer:
            return google_error("expired")
    else:
        # Someone may have registered this email since the Google step.
        customer = Customer.objects.filter(email__iexact=person["email"]).first()
    if customer and not customer.is_active:
        return google_error("inactive")
    if customer and customer.google_sub:
        return google_error("linked_other")
    created = customer is None
    if created:
        first = text(data, "firstName")
        if not first:
            return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400,
                         fields={"firstName": "required"})
        customer = Customer(email=person["email"], source="store", first_name=first,
                            last_name=text(data, "lastName"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    try:
        validate_password(password, user=customer)
    except DjangoValidationError as e:
        return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400,
                     fields={"password": list(e.messages)})
    customer.password = make_password(password)
    customer.google_sub = person["sub"]
    customer.email_verified = True
    return google_signed_in(customer, 201 if created else 200)


# ---------- Signed-in customer ----------
@api_view(["GET", "PUT"])
@permission_classes([IsCustomer])
def me(request):
    customer = current_customer(request)
    if not customer:
        return error("Signed out / تم تسجيل الخروج", "signed_out", 401)
    if request.method == "PUT":
        data = request.data if isinstance(request.data, dict) else {}
        first = text(data, "firstName")
        if not first:
            return error("Name is required / الاسم مطلوب", "invalid", 400, fields={"firstName": "required"})
        phone = optional_mobile(data.get("phone"))
        if phone is None:
            return error("Invalid mobile number / رقم الموبايل غير صحيح", "invalid", 400, fields={"phone": "invalid"})
        customer.first_name, customer.last_name = first, text(data, "lastName")
        customer.phone = phone
        customer.save(update_fields=["first_name", "last_name", "phone", "updated_at"])
    return Response({"customer": customer_dto(customer)})


@api_view(["POST"])
@permission_classes([IsCustomer])
def change_password(request):
    customer = current_customer(request)
    data = request.data if isinstance(request.data, dict) else {}
    if not customer or not check_password(str(data.get("current", "")), customer.password):
        return error("Current password is incorrect / كلمة المرور الحالية غير صحيحة", "credentials", 400)
    try:
        validate_password(str(data.get("new", "")), user=customer)
    except DjangoValidationError as e:
        return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid", 400, fields={"new": e.messages})
    customer.password = make_password(str(data["new"]))
    customer.save(update_fields=["password", "updated_at"])
    # Other browsers are signed out; this one continues with the new password.
    return sessions.sign_in_customer(Response({"ok": True}), customer.id)


@api_view(["GET", "POST"])
@permission_classes([IsCustomer])
def addresses(request):
    customer = current_customer(request)
    if not customer:
        return error("Signed out / تم تسجيل الخروج", "signed_out", 401)
    if request.method == "POST":
        values, errors = address_values(request.data if isinstance(request.data, dict) else {})
        if errors:
            return error("Check the delivery address / راجع عنوان التوصيل", "invalid", 400, fields=errors)
        if customer.addresses.count() >= 20:
            return error("Too many addresses / عناوين كثيرة", "invalid", 400)
        first = not customer.addresses.exists()
        if request.data.get("isDefault") and not first:
            customer.addresses.update(is_default=False)
        Address.objects.create(customer=customer, is_default=first or bool(request.data.get("isDefault")), **values)
    return Response({"addresses": [address_dto(a) for a in customer.addresses.order_by("-is_default", "id")]})


@api_view(["PUT", "DELETE"])
@permission_classes([IsCustomer])
def address_detail(request, address_id):
    customer = current_customer(request)
    address = Address.objects.filter(customer=customer, pk=address_id).first() if customer else None
    if not address:
        return error("Address not found / العنوان غير موجود", "not_found", 404)
    if request.method == "DELETE":
        was_default = address.is_default
        address.delete()
        if was_default and (next_default := customer.addresses.order_by("id").first()):
            next_default.is_default = True
            next_default.save(update_fields=["is_default"])
    else:
        values, errors = address_values(request.data if isinstance(request.data, dict) else {})
        if errors:
            return error("Check the delivery address / راجع عنوان التوصيل", "invalid", 400, fields=errors)
        for k, v in values.items():
            setattr(address, k, v)
        if request.data.get("isDefault"):
            customer.addresses.update(is_default=False)
            address.is_default = True
        address.save()
    return Response({"addresses": [address_dto(a) for a in customer.addresses.order_by("-is_default", "id")]})


@api_view(["POST"])
@permission_classes([IsCustomer])
def checkout(request):
    customer = current_customer(request)
    if not customer:
        return error("Signed out / تم تسجيل الخروج", "signed_out", 401)
    payload = request.data if isinstance(request.data, dict) else {}
    # A logo arrives as the image itself (a data URL) and is stored here in
    # the private order files.
    new_logos = []
    try:
        payload = {**payload, "items": store_logos(payload.get("items"), new_logos)}
    except CheckoutError as e:
        remove_unused_logos(new_logos)
        return checkout_error(e)
    checkout_url = None
    try:
        paymob.expire_checkouts(limit=20)
        if payload.get("paymentMethod") == CARD_METHOD:
            order, created, checkout_url = paymob.start_checkout(customer, payload)
        else:
            order, created = place_order(customer, payload)
    except CheckoutError as e:
        remove_unused_logos(new_logos)
        return checkout_error(e)
    result = {"order": order_dto(orders_queryset().get(pk=order.pk))}
    if checkout_url:
        result["checkoutUrl"] = checkout_url
    elif created:
        send_order_confirmation(order, request, request_locale(payload))
    return Response(result, status=201 if created else 200)


@api_view(["POST"])
@permission_classes([AllowAny])
def checkout_guest(request):
    """Buying without an account: the delivery form plus an email for the
    confirmation. Cash on delivery only for now. The reply carries the
    order's private key, which opens it at /order-confirmation?key=."""
    payload = request.data if isinstance(request.data, dict) else {}
    email = registration_email(payload.get("email"))
    if email is None or is_disposable(email):
        return error("Check the email address / راجع البريد الإلكتروني", "invalid", 400,
                     fields={"email": "invalid"})
    new_logos = []
    try:
        payload = {**payload, "items": store_logos(payload.get("items"), new_logos)}
        paymob.expire_checkouts(limit=20)
        order, created = place_order(None, payload, guest_email=email)
    except CheckoutError as e:
        remove_unused_logos(new_logos)
        return checkout_error(e)
    key = guest_key_for(order)
    if created:
        send_order_confirmation(order, request, request_locale(payload), guest_key=key)
    return Response(
        {"order": order_dto(orders_queryset().get(pk=order.pk)), "accessKey": key},
        status=201 if created else 200,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def guest_order_view(request, number):
    """A guest's order, opened with the key from its link (no account)."""
    order = guest_order(number, request.GET.get("key", ""))
    if not order:
        return error("Order not found / الطلب غير موجود", "not_found", 404)
    return Response({"order": order_dto(orders_queryset().get(pk=order.pk)), "emailOn": settings.KENT_EMAIL_CODES})


@api_view(["GET"])
@permission_classes([IsCustomer])
def my_orders(request):
    orders = orders_queryset().filter(customer_id=request.user.customer_id).exclude(events__kind=CUSTOMER_HIDDEN)
    return Response({"orders": [order_dto(o) for o in orders]})


@api_view(["GET", "POST"])
@permission_classes([IsCustomer])
def my_order(request, number):
    if request.method == "POST":
        customer = current_customer(request)
        if not customer:
            return error("Signed out / تم تسجيل الخروج", "signed_out", 401)
        payload = request.data if isinstance(request.data, dict) else {}
        try:
            manage_customer_order(customer, number, payload)
        except CheckoutError as e:
            return checkout_error(e)
        if payload.get("action") == "hide":
            return Response({"hidden": True})
    order = (
        orders_queryset().filter(customer_id=request.user.customer_id, number=number)
        .exclude(events__kind=CUSTOMER_HIDDEN).first()
    )
    if not order:
        return error("Order not found / الطلب غير موجود", "not_found", 404)
    return Response({"order": order_dto(order)})


# ---------- Staff ----------
PAGE = 50


def store_logos(items, new_logos=None):
    """Replaces each line's personalization logo (a data URL from the cart)
    with its stored /order-files/ address. A browser can never name a stored
    file itself, so nobody can attach someone else's private file. Files
    stored for the first time are added to new_logos, so a checkout that
    then fails can remove them again."""
    from files.images import ImageFileError, store_logo_noting_new

    if not isinstance(items, list):
        return items
    result = []
    for line in items:
        if not isinstance(line, dict):
            result.append(line)
            continue
        personal = line.get("personalization")
        if isinstance(personal, dict) and isinstance(personal.get("logo"), str) and personal["logo"]:
            if not personal["logo"].startswith("data:"):
                raise CheckoutError("personalization", "Invalid logo")
            try:
                address, new = store_logo_noting_new(personal["logo"])
            except ImageFileError:
                raise CheckoutError("personalization", "The logo must be a PNG, JPG or WebP image under 1 MB")
            if new and new_logos is not None:
                new_logos.append(address)
            personal = {**personal, "logo": address}
            line = {**line, "personalization": personal}
        result.append(line)
    return result


def remove_unused_logos(addresses):
    """After a failed checkout: deletes the logos it stored, unless an order
    uses the same file (same image, so same name) by now."""
    import logging

    from files.storage import StorageError, storage_for

    for address in addresses:
        if not OrderItem.objects.filter(customization__logo=address).exists():
            # Best effort: a storage hiccup must not hide the buyer's real
            # error behind a server error; the file is only left behind.
            try:
                storage_for("orders").remove(address.removeprefix("/order-files/"))
            except StorageError:
                logging.getLogger(__name__).exception("Could not remove an unused logo %s", address)


@api_view(["GET"])
@permission_classes([require("orders:read")])
def staff_orders(request):
    listed = orders_in_staff_list(orders_queryset())
    archived = archived_order_ids()
    listed_orders = listed.exclude(pk__in=archived)
    # ?archived=1 lists the archive instead of the active orders.
    queryset = (
        listed.filter(pk__in=archived) if request.query_params.get("archived") == "1" else listed_orders
    )
    if (status := request.query_params.get("status")) and status in Order.Status.values:
        queryset = queryset.filter(status=status)
    if q := request.query_params.get("q", "").strip():
        filters = Q(contact__name__icontains=q) | Q(contact__email__icontains=q) | Q(contact__phone__icontains=q)
        if q.lstrip("#").isdigit():
            filters |= Q(number=int(q.lstrip("#")))
        queryset = queryset.filter(filters)
    page = max(1, int(request.query_params.get("page", "1") or 1)) if request.query_params.get("page", "1").isdigit() else 1
    total = queryset.count()
    rows = queryset.order_by("-placed_at")[(page - 1) * PAGE : page * PAGE]
    counts = dict(listed_orders.values_list("status").annotate(n=Count("id")))
    return Response({
        "orders": [order_dto(o, staff=True) for o in rows],
        "total": total, "page": page, "pageSize": PAGE, "statusCounts": counts,
        "archivedCount": listed.filter(pk__in=archived).count(),
    })


@api_view(["GET"])
@permission_classes([require("orders:read")])
def staff_order(request, number):
    order = orders_queryset().filter(number=number).first()
    if not order:
        return error("Order not found / الطلب غير موجود", "not_found", 404)
    return Response({"order": order_dto(order, staff=True)})


@api_view(["POST"])
@permission_classes([require("orders:write")])
def staff_order_status(request, number):
    status = request.data.get("status") if isinstance(request.data, dict) else None
    if status not in Order.Status.values:
        return error("Unknown status / حالة غير معروفة", "invalid", 400)
    try:
        change_status(number, status, actor=request.user.actor, role=request.user.role,
                      note=str(request.data.get("note") or ""), version=request.data.get("version"))
    except CheckoutError as e:
        return checkout_error(e)
    return Response({"order": order_dto(orders_queryset().get(number=number), staff=True)})


@api_view(["POST"])
@permission_classes([require("orders:delete")])
def staff_order_delete(request, number):
    if not isinstance(request.data, dict) or request.data.get("confirm") is not True:
        return error("Confirm order deletion / أكّد حذف الطلب", "confirmation_required", 400)
    try:
        delete_order_from_staff_list(number, actor=request.user.actor, role=request.user.role)
    except CheckoutError as e:
        return checkout_error(e)
    return Response({"deleted": True, "order": order_dto(orders_queryset().get(number=number), staff=True)})


@api_view(["POST"])
@permission_classes([require("orders:delete")])
def staff_order_archive(request, number):
    archive = request.data.get("archive") if isinstance(request.data, dict) else None
    if not isinstance(archive, bool):
        return error("Choose archive or restore / اختر الأرشفة أو الإرجاع", "invalid", 400)
    try:
        archive_order(number, archive, actor=request.user.actor, role=request.user.role)
    except CheckoutError as e:
        return checkout_error(e)
    return Response({"order": order_dto(orders_queryset().get(number=number), staff=True)})


@api_view(["POST"])
@permission_classes([require("payments:write")])
def staff_order_paid(request, number):
    try:
        mark_paid(number, actor=request.user.actor, role=request.user.role,
                  reference=str((request.data or {}).get("reference") or ""),
                  version=(request.data or {}).get("version"))
    except CheckoutError as e:
        return checkout_error(e)
    return Response({"order": order_dto(orders_queryset().get(number=number), staff=True)})


def customer_stats(queryset):
    return queryset.annotate(
        order_count=Count("orders", filter=COUNTED, distinct=True),
        units=Sum("orders__items__quantity", filter=COUNTED),
        spent=Sum("orders__items__line_total", filter=COUNTED),
        last_order=Max("orders__placed_at"),
    )


def customer_row(c):
    return {
        **customer_dto(c),
        "orders": c.order_count,
        "units": c.units or 0,
        "spent": number(c.spent) if c.spent is not None else 0,
        "lastOrderAt": iso(c.last_order),
        "hasAccount": bool(c.password),
        "source": c.source,
    }


@api_view(["GET"])
@permission_classes([require("customers:read")])
def staff_customers(request):
    queryset = Customer.objects.all()
    if q := request.query_params.get("q", "").strip():
        queryset = queryset.filter(
            Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(phone__icontains=q)
        )
    rows = list(
        customer_stats(queryset.prefetch_related("addresses")).order_by("-last_order", "-created_at")[:500]
    )
    # Where each customer is: their default (or first) saved address, else the
    # address of their latest order.
    latest = {}
    for customer_id, address in (
        Order.objects.filter(customer_id__in=[c.pk for c in rows])
        .order_by("customer_id", "-placed_at")
        .values_list("customer_id", "shipping_address")
    ):
        latest.setdefault(customer_id, address or {})

    def location(c):
        saved = sorted(c.addresses.all(), key=lambda a: (not a.is_default, a.pk))
        if saved:
            return {"city": saved[0].city, "governorate": saved[0].governorate}
        address = latest.get(c.pk) or {}
        if address.get("city") or address.get("governorate"):
            return {"city": address.get("city", ""), "governorate": address.get("governorate", "")}
        return None

    return Response({"customers": [{**customer_row(c), "location": location(c)} for c in rows]})


@api_view(["GET"])
@permission_classes([require("customers:read")])
def staff_customer(request, customer_id):
    customer = customer_stats(Customer.objects.filter(pk=customer_id)).first()
    if not customer:
        return error("Customer not found / العميل غير موجود", "not_found", 404)
    orders = orders_queryset().filter(customer=customer)
    return Response({
        "customer": customer_row(customer),
        "addresses": [address_dto(a) for a in customer.addresses.all()],
        "orders": [order_dto(o, staff=True) for o in orders],
    })



@api_view(["POST"])
@permission_classes([require("customers:password")])
def staff_customer_password(request, customer_id):
    """A new password set by staff for a customer who forgot theirs."""
    data = request.data if isinstance(request.data, dict) else {}
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    customer = Customer.objects.filter(pk=customer_id).first()
    if customer is None:
        return error("Customer not found / العميل غير موجود", "not_found", 404)
    try:
        validate_password(password, user=customer)
    except DjangoValidationError as e:
        return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid", 400,
                     fields={"password": list(e.messages)})
    set_customer_password(customer_id, password, actor=request.user.actor, role=request.user.role)
    return Response({"ok": True})


@api_view(["POST"])
@permission_classes([require("customers:delete")])
def staff_customer_delete(request, customer_id):
    """Manual deletion by a Super Admin; the staff screen confirms first."""
    if not isinstance(request.data, dict) or request.data.get("confirm") is not True:
        return error("Confirm the deletion / أكّد الحذف", "confirm", 400)
    try:
        result = delete_customer(customer_id, actor=request.user.actor, role=request.user.role)
    except CheckoutError as e:
        return checkout_error(e)
    return Response({"deleted": result})
