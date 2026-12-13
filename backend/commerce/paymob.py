"""Reserve the order before asking Paymob to charge, then reconcile the callback."""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from . import paymob_gateway as gateway
from .models import Customer, Order, Payment, PaymobCheckout
from .services import CheckoutError, apply_status, event, place_order

CALLBACK_GRACE = timedelta(minutes=30)
# A new card checkout may replace an unpaid one once its hosted link has been
# expired this long (a moment for a last callback), instead of waiting for
# the full callback grace.
REPLACE_AFTER = timedelta(minutes=2)
PAYMENT_EVENT = "paymob_paid"


def payment_url(order, config):
    attempt = order.paymob_checkout
    if order.status != Order.Status.AWAITING_PAYMENT or attempt.expires_at <= timezone.now():
        return None
    return gateway.hosted_url(config, attempt.client_secret)


@transaction.atomic
def start_checkout(customer, payload):
    config = gateway.configuration()
    if not config:
        raise CheckoutError("payment", "Card payment is unavailable")
    key = payload.get("idempotencyKey")
    if not isinstance(key, str) or not 1 <= len(key.strip()) <= 64 or key != key.strip():
        raise CheckoutError("payment", "A checkout key is required")
    customer = Customer.objects.select_for_update(no_key=True).filter(pk=customer.pk, is_active=True).first()
    if not customer:
        raise CheckoutError("signed_out", "Sign in again", status=401)
    if not customer.email:
        raise CheckoutError("payment", "An email address is required for card payment")
    existing = Order.objects.select_related("paymob_checkout").filter(
        customer=customer, status=Order.Status.AWAITING_PAYMENT,
    ).first()
    if existing and existing.idempotency_key != key:
        cutoff = timezone.now() - REPLACE_AFTER
        # The link of the earlier attempt has expired: release it now so the
        # customer can start again (a late payment still shows for review).
        if not expire_checkout(existing.pk, cutoff):
            raise CheckoutError("payment_pending", "Finish the existing card checkout first",
                                status=409, resumeNumber=existing.number)

    order, created = place_order(customer, payload)
    if created:
        try:
            locale = "en" if payload.get("locale") == "en" else "ar"
            remote_id, secret = gateway.create_intention(config, order, locale=locale)
        except gateway.PaymobUnavailable:
            # There is no customer-facing payment URL yet. Roll back the order
            # and its stock reservation if the intention cannot be opened.
            raise CheckoutError("payment_unavailable", "Could not open Paymob checkout", status=502) from None
        PaymobCheckout.objects.create(
            order=order,
            provider_order_id=remote_id,
            client_secret=secret,
            integration_ids=list(config.integration_ids),
            expires_at=timezone.now() + timedelta(seconds=gateway.LINK_TTL_SECONDS),
        )
    return order, created, payment_url(order, config)


@transaction.atomic
def process_transaction(obj):
    attempt = PaymobCheckout.objects.filter(provider_order_id=obj["order"]["id"]).first()
    if not attempt:
        return False
    order = Order.objects.select_for_update().get(pk=attempt.order_id)
    if (
        obj["integration_id"] not in attempt.integration_ids
        or obj["currency"] != order.currency
        or obj["amount_cents"] != int(order.total * 100)
        or obj["source_data"]["type"] != "card"
    ):
        return False
    if (
        obj["pending"] is not False
        or obj["is_standalone_payment"] is not True
        or any(obj[key] is not False for key in (
            "is_auth", "is_capture", "is_refunded", "is_voided", "has_parent_transaction"
        ))
    ):
        return True

    payments = order.payments.filter(kind=Payment.Kind.PAYMENT, method=gateway.CARD_METHOD)
    reservation = payments.filter(reference="").first()
    if obj["success"] is not True or obj["error_occured"] is not False:
        if order.status == Order.Status.AWAITING_PAYMENT and reservation:
            reservation.status = Payment.Status.FAILED
            reservation.save(update_fields=["status"])
        return True

    reference = str(obj["id"])
    if Payment.objects.filter(method=gateway.CARD_METHOD, kind=Payment.Kind.PAYMENT, reference=reference).exists():
        return True
    if not reservation:
        reservation = Payment(order=order, method=gateway.CARD_METHOD, amount=order.total)
    reservation.reference = reference
    reservation.status = Payment.Status.SUCCEEDED
    reservation.created_at = timezone.now()
    reservation.save()

    before = order.status
    if before == Order.Status.AWAITING_PAYMENT:
        order.status = Order.Status.PENDING
        order.placed_at = reservation.created_at
    order.payment_status = Order.PaymentStatus.PAID
    order.save(update_fields=["payment_status", "status", "placed_at", "updated_at"])
    if attempt.client_secret:
        attempt.client_secret = ""
        attempt.save(update_fields=["client_secret"])
    # An expired order can receive a late capture. Preserve the money movement
    # for the payments screen without sending the released stock to fulfilment.
    event(order, PAYMENT_EVENT, actor="paymob", before=before, after="paid", note=reference)
    return True


@transaction.atomic
def expire_checkout(order_id, cutoff):
    order = Order.objects.select_for_update().filter(pk=order_id).first()
    if not order or order.status != Order.Status.AWAITING_PAYMENT or order.paymob_checkout.expires_at > cutoff:
        return False
    apply_status(order, Order.Status.CANCELLED, actor="system:paymob")
    PaymobCheckout.objects.filter(order=order).update(client_secret="")
    order.payments.filter(kind=Payment.Kind.PAYMENT, status=Payment.Status.PENDING).update(
        status=Payment.Status.FAILED
    )
    return True


def expire_checkouts(limit=50):
    # Installations that have only accepted cash can use checkout before the
    # hosted-payment table is deployed. Existing card reservations still need
    # cleanup if a merchant subsequently disables the provider.
    if not Order.objects.filter(
        payment_method=gateway.CARD_METHOD, status=Order.Status.AWAITING_PAYMENT,
    ).exists():
        return 0
    cutoff = timezone.now() - CALLBACK_GRACE
    ids = list(PaymobCheckout.objects.filter(
        expires_at__lte=cutoff, order__status=Order.Status.AWAITING_PAYMENT
    ).order_by("expires_at").values_list("order_id", flat=True)[:limit])
    return sum(expire_checkout(order_id, cutoff) for order_id in ids)
