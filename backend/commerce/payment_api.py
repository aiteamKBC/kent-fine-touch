from django.db.models import Exists, OuterRef, Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from catalog.records import iso, number
from kent.permissions import IsCustomer, require

from .api import current_customer, error
from .models import Order, OrderEvent, Payment, PaymobCheckout
from .paymob import PAYMENT_EVENT, payment_url, process_transaction
from .paymob_gateway import CARD_METHOD, configuration, signed_transaction


@api_view(["POST"])
@permission_classes([AllowAny])
def paymob_webhook(request):
    if isinstance(request.data, dict) and request.data.get("type") == "TOKEN":
        # The shop does not use saved cards.
        return Response({"ok": True})
    obj = signed_transaction(request.data, request.query_params.get("hmac", ""))
    if obj is None:
        return error("Invalid Paymob signature", "invalid_signature", 403)
    if any(type(value) is not int or not 0 < value < 2**63 for value in (
        obj["order"]["id"], obj["id"], obj["integration_id"], obj["amount_cents"]
    )):
        return error("Invalid transaction", "invalid_transaction", 400)
    if not process_transaction(obj):
        return error("The transaction does not match a checkout", "payment_mismatch", 409)
    return Response({"ok": True})


@api_view(["GET"])
@permission_classes([IsCustomer])
def resume_paymob(request, number):
    customer = current_customer(request)
    if not customer:
        return error("Sign in again", "signed_out", 401)
    order = Order.objects.select_related("paymob_checkout").filter(
        customer=customer, number=number, payment_method=CARD_METHOD,
    ).first()
    if not order:
        return error("Order not found", "not_found", 404)
    config = configuration()
    url = payment_url(order, config) if config else None
    return Response({"checkoutUrl": url})


@api_view(["GET"])
@permission_classes([require("payments:write")])
def staff_payments(request):
    if request.query_params.get("alerts") == "1":
        events = OrderEvent.objects.filter(kind=PAYMENT_EVENT).select_related("order")
        return Response({"alerts": [
            {
                "id": e.pk,
                "number": e.order.number,
                "review": e.before != Order.Status.AWAITING_PAYMENT,
            }
            for e in events.order_by("-pk")[:100]
        ]})

    rows = Payment.objects.select_related("order").filter(kind=Payment.Kind.PAYMENT)
    query = request.query_params.get("q", "").strip()[:60]
    if query:
        if query.lstrip("#").isascii() and query.lstrip("#").isdigit() and len(query.lstrip("#")) <= 9:
            rows = rows.filter(Q(order__number=int(query.lstrip("#"))) | Q(reference=query))
        else:
            rows = rows.filter(reference=query)
    raw_page = request.query_params.get("page", "1")
    page = max(1, int(raw_page)) if raw_page.isascii() and raw_page.isdigit() and len(raw_page) <= 5 else 1
    size = 30
    offset = (page - 1) * size
    payments = []
    now = timezone.now()
    review_events = OrderEvent.objects.filter(
        order_id=OuterRef("order_id"), kind=PAYMENT_EVENT, note=OuterRef("reference"),
    ).exclude(before=Order.Status.AWAITING_PAYMENT)
    rows = rows.annotate(needs_review=Exists(review_events)).order_by("-created_at", "-pk")
    page_rows = list(rows[offset:offset + size + 1])
    card_order_ids = {
        p.order_id for p in page_rows
        if p.method == CARD_METHOD and p.status != Payment.Status.SUCCEEDED
    }
    # Only an unpaid card transaction needs its hosted session's expiry.
    # A page of ordinary payments needs no query against the Paymob table.
    expirations = dict(
        PaymobCheckout.objects.filter(order_id__in=card_order_ids).values_list("order_id", "expires_at")
    )
    for p in page_rows:
        order = p.order
        status = p.status
        if p.method == CARD_METHOD:
            if status == Payment.Status.SUCCEEDED and (p.needs_review or order.status == Order.Status.CANCELLED):
                status = "review"
            elif status != Payment.Status.SUCCEEDED:
                expires_at = expirations.get(p.order_id)
                if order.status == Order.Status.CANCELLED or (expires_at is not None and expires_at <= now):
                    status = "expired"
        elif status == Payment.Status.PENDING and order.status == Order.Status.CANCELLED:
            status = "cancelled"
        payments.append({
            "id": p.id, "number": order.number, "method": p.method, "amount": number(p.amount),
            "currency": order.currency, "status": status, "date": iso(p.created_at),
            "reference": p.reference,
        })
    return Response({"payments": payments[:size], "hasMore": len(payments) > size})
