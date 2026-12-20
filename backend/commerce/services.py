"""Checkout and order lifecycle.

Every amount is computed here from the database. Nothing priced by the
browser is trusted: the client sends variant IDs, quantities and
personalization text only.
"""

import hashlib
import uuid
from collections import Counter
from dataclasses import dataclass
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import transaction
from django.db.models import OuterRef, Q, Subquery
from django.utils.crypto import constant_time_compare, salted_hmac
from django.utils import timezone

from catalog.models import Product, Variant
from catalog.records import record_audit

from .contact import address_values
from .models import Address, Customer, Order, OrderCounter, OrderEvent, OrderItem, Payment, Source
from .paymob_gateway import CARD_METHOD, configuration

MAX_LINES = 50
MAX_QUANTITY = 99
PERSONAL_FIELDS = ("name", "text", "instructions", "logo")
ORDER_DELETED = "staff_deleted"
# Delivered or returned orders can be hidden from the active orders list and
# brought back. Nothing else changes: sales, stock and the customer's view stay.
ORDER_ARCHIVED = "staff_archived"
ORDER_RESTORED = "staff_restored"
# A customer removed a cancelled order from their own "My orders" list. The
# order itself, its history and the sales records stay.
CUSTOMER_HIDDEN = "customer_hidden"
class CheckoutError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, **extra):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.extra = extra


def payment_methods():
    methods = [m for m in settings.KENT_PAYMENT_METHODS if m == "cod"]
    if configuration():
        methods.append(CARD_METHOD)
    return methods


def tracked(variant: Variant) -> bool:
    return bool(variant.tracker)


def limited(variant: Variant) -> bool:
    """Stock limits the quantity (the interface's `maxQuantity`)."""
    return bool(variant.tracker) and variant.policy != "continue"


def touch(product_ids):
    """Stock changed: bump the products' revision so every cached catalog
    (storefront, admin) sees the new inventory at once."""
    Product.objects.filter(pk__in=set(product_ids)).update(updated_at=timezone.now())


def next_number() -> int:
    counter = OrderCounter.objects.select_for_update().first()
    if counter is None:
        counter = OrderCounter.objects.create(last=1000)
        counter = OrderCounter.objects.select_for_update().get(pk=counter.pk)
    counter.last += 1
    counter.save(update_fields=["last"])
    return counter.last


def event(order, kind, *, actor, role="", before="", after="", note=""):
    OrderEvent.objects.create(
        order=order, kind=kind, before=before, after=after, note=note,
        actor=actor, role=role, created_at=timezone.now(),
    )


@dataclass
class Line:
    variant: Variant
    product: Product
    quantity: int
    personalization: dict


def clean_personalization(product: Product, raw) -> dict:
    if raw in (None, {}):
        return {}
    if not isinstance(raw, dict):
        raise CheckoutError("personalization", "Invalid personalization")
    config = product.customization or {}
    values = {k: v for k, v in raw.items() if isinstance(v, str) and v.strip()}
    if not values:
        return {}
    if not config.get("enabled"):
        raise CheckoutError("personalization", "This product does not offer personalization")
    limit = int(config.get("limit") or 0)
    for key, value in values.items():
        if key not in PERSONAL_FIELDS or not config.get(key):
            raise CheckoutError("personalization", f"Personalization field not offered: {key}")
        if key == "logo":
            # Checkout stores the logo first (store_logos) and passes its
            # private name; a browser can never name a stored file itself.
            if not value.startswith("/order-files/"):
                raise CheckoutError("personalization", "Invalid logo")
        elif len(value) > limit:
            raise CheckoutError("personalization", "Personalization is too long")
    return values


def resolve_lines(items) -> list[Line]:
    if not isinstance(items, list) or not 0 < len(items) <= MAX_LINES:
        raise CheckoutError("cart", "The cart is empty or too large")
    ids = []
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("variantId"), str):
            raise CheckoutError("cart", "Invalid cart line")
        quantity = item.get("quantity")
        if not isinstance(quantity, int) or not 1 <= quantity <= MAX_QUANTITY:
            raise CheckoutError("quantity", "Invalid quantity")
        ids.append(item["variantId"])
    # Row locks: concurrent checkouts cannot both take the last unit.
    # Only the variant rows (of="self"): a product save locks the product and
    # then its variants, so locking products here too could deadlock with it.
    variants = {
        v.id: v
        for v in Variant.objects.select_for_update(of=("self",)).select_related("product").defer("product__source")
        .filter(id__in=ids).order_by("pk")
    }
    lines = []
    for item in items:
        variant = variants.get(item["variantId"])
        product = variant.product if variant else None
        if (
            not variant
            or not product.is_public
            or variant.incomplete
            or variant.price <= 0
        ):
            raise CheckoutError(
                "unavailable", "A product in the cart is no longer available",
                status=409, variantId=item["variantId"],
            )
        lines.append(
            Line(variant, product, item["quantity"],
                 clean_personalization(product, item.get("personalization")))
        )
    wanted: dict[str, int] = {}
    for line in lines:
        wanted[line.variant.id] = wanted.get(line.variant.id, 0) + line.quantity
    for vid, quantity in wanted.items():
        variant = variants[vid]
        if limited(variant) and quantity > max(0, variant.inventory):
            raise CheckoutError(
                "stock", "Not enough stock", status=409,
                variantId=vid, available=max(0, variant.inventory),
            )
    return lines


def address_snapshot(customer: Customer, data) -> dict:
    if not isinstance(data, dict):
        raise CheckoutError("address", "A delivery address is required")
    country = "EG"
    if data.get("addressId"):
        address_id = data["addressId"]
        # A text or negative id would otherwise reach the database and fail there.
        if isinstance(address_id, bool) or not isinstance(address_id, int) or address_id < 1:
            raise CheckoutError("address", "Address not found", status=404)
        address = Address.objects.filter(customer=customer, pk=address_id).first()
        if not address:
            raise CheckoutError("address", "Address not found", status=404)
        data = {
            "name": address.name, "phone": address.phone, "line1": address.line1,
            "line2": address.line2, "city": address.city,
            "governorate": address.governorate,
        }
        country = address.country
    values, errors = address_values(data)
    if errors:
        raise CheckoutError(
            "address", "Check the delivery address", field=next(iter(errors)), fields=errors,
        )
    return {**values, "country": country}


def snapshot_item(order, variant, quantity, personalization=None):
    product = variant.product
    # Owner rule: personalization is free on every product. A charge stored on
    # a product (from the old editor or Shopify) is ignored.
    charge = Decimal(0)
    return OrderItem(
        order=order, product=product, variant=variant,
        title_ar=product.title_ar, title_en=product.title_en,
        options=variant.options, sku=variant.sku, quantity=quantity,
        unit_price=variant.price, customization=personalization or None,
        customization_charge=charge, line_total=(variant.price + charge) * quantity,
    )


# Orders not yet reviewed by staff hold stock without payment; a few at a
# time per buyer is plenty, and stops one person emptying the store.
MAX_OPEN_ORDERS = 3
OPEN_STATUSES = (Order.Status.PENDING, Order.Status.AWAITING_PAYMENT)


def check_open_orders(customer, email: str, phone: str):
    """Refuses a new order while the buyer already has MAX_OPEN_ORDERS
    waiting for review (an account's own; a guest's by email or mobile)."""
    if customer is not None:
        mine = Q(customer=customer)
    else:
        mine = Q(customer__isnull=True) & (Q(contact__email__iexact=email) | Q(contact__phone=phone))
    if Order.objects.filter(mine, status__in=OPEN_STATUSES).count() >= MAX_OPEN_ORDERS:
        raise CheckoutError(
            "open_orders", "You already have orders waiting for review / لديك طلبات قيد المراجعة بالفعل",
            status=409,
        )


def guest_key_digest(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def guest_key_for(order: Order) -> str:
    """The private key in a guest's order link: derived from the order and
    SECRET_KEY, so a repeated submission returns the same working link.
    Only its digest is stored."""
    return salted_hmac("kent-guest-order", str(order.id)).hexdigest()[:32]


def guest_order(number, key) -> Order | None:
    """A guest's order, opened with the private key from its link. The link
    keeps working after the order joins an account (same email confirmed)."""
    if not isinstance(key, str) or not key or len(key) > 100:
        return None
    order = Order.objects.filter(number=number).exclude(access_key="").first()
    if order and constant_time_compare(order.access_key, guest_key_digest(key)):
        return order
    return None


def claim_guest_orders(customer: Customer) -> int:
    """Guest orders placed with this email join the account, but only once
    the email is proven to be the customer's (Google, or an emailed code):
    an unconfirmed address could belong to someone else."""
    if not customer.email_verified or not customer.email:
        return 0
    return Order.objects.filter(
        customer__isnull=True, source=Source.STORE, contact__email__iexact=customer.email,
    ).exclude(access_key="").update(customer=customer)


@transaction.atomic
def place_order(customer: Customer | None, payload: dict, *, guest_email: str = "") -> tuple[Order, bool]:
    """Creates an order. Returns (order, created); a repeated submission with
    the same idempotency key returns the original order. Without a customer
    it is a guest order: contact comes from the form and the email given, and
    order.guest_key (set only on a new guest order) opens it later."""
    guest = customer is None
    key = str(payload.get("idempotencyKey") or "")[:64]
    if key:
        # One checkout at a time per customer (guests: one at a time), so a
        # double-submitted form finds the first order here instead of
        # creating a second one.
        if guest:
            OrderCounter.objects.select_for_update().first()
            existing = Order.objects.filter(
                customer__isnull=True, idempotency_key=key, contact__email=guest_email,
            ).first()
        else:
            Customer.objects.select_for_update().filter(pk=customer.pk).first()
            existing = Order.objects.filter(customer=customer, idempotency_key=key).first()
        if existing:
            if existing.payment_method != payload.get("paymentMethod"):
                raise CheckoutError("order_changed", "This checkout already used another payment method", status=409)
            return existing, False
    method = payload.get("paymentMethod")
    if method not in payment_methods():
        raise CheckoutError("payment", "This payment method is not available")
    if guest and method == CARD_METHOD:
        raise CheckoutError("payment", "Card payment needs an account for now")
    lines = resolve_lines(payload.get("items"))
    if guest and isinstance(payload.get("address"), dict) and payload["address"].get("addressId"):
        raise CheckoutError("address", "A delivery address is required")
    address = address_snapshot(customer, payload.get("address"))
    check_open_orders(customer, guest_email, address["phone"])
    notes = str(payload.get("notes") or "").strip()[:1000]

    now = timezone.now()
    subtotal = Decimal(0)
    customization_total = Decimal(0)
    order = Order(id=uuid.uuid4())
    guest_key = guest_key_for(order) if guest else ""
    order = Order.objects.create(
        id=order.id,
        number=next_number(), customer=customer, payment_method=method,
        status=Order.Status.AWAITING_PAYMENT if method == CARD_METHOD else Order.Status.PENDING,
        shipping_address=address, notes=notes, placed_at=now,
        contact={
            "name": address["name"] if guest else " ".join(p for p in [customer.first_name, customer.last_name] if p),
            "email": guest_email if guest else customer.email or "", "phone": address["phone"],
            **({"guest": True} if guest else {}),
        },
        idempotency_key=key, source="store",
        # Only a digest is kept; the key itself travels in the guest's link.
        access_key=guest_key_digest(guest_key) if guest else "",
    )
    order.guest_key = guest_key
    for line in lines:
        item = snapshot_item(order, line.variant, line.quantity, line.personalization)
        item.save()
        subtotal += item.unit_price * line.quantity
        customization_total += item.customization_charge * line.quantity
        if tracked(line.variant):
            line.variant.inventory -= line.quantity
            line.variant.save(update_fields=["inventory"])
    touch(line.product.pk for line in lines if tracked(line.variant))
    order.subtotal = subtotal
    order.customization_total = customization_total
    # The store charges no shipping: the total is the products and personalization.
    order.total = subtotal + customization_total
    order.save(update_fields=["subtotal", "customization_total", "total"])
    Payment.objects.create(
        order=order, kind="payment", status="pending", method=method,
        amount=order.total, created_at=now,
    )
    if not guest and payload.get("saveAddress") and not (isinstance(payload.get("address"), dict) and payload["address"].get("addressId")):
        Address.objects.create(
            customer=customer, is_default=not customer.addresses.exists(),
            **{k: address[k] for k in ("name", "phone", "line1", "line2", "city", "governorate", "country")},
        )
    event(order, "placed", actor="guest" if guest else f"customer:{customer.id}", after=order.status)
    return order, True


# ---------- Customer deletion (Super Admin, manual only) ----------
@transaction.atomic
def delete_customer(customer_id, *, actor: str, role: str):
    """Deletes a customer account by hand. Orders, their items, payments and
    events stay: each order keeps its own copy of the buyer (contact) and the
    delivery address, and only loses the link to the account. The account's
    saved addresses and bag go with it. Nothing else ever deletes a
    customer (cancelling orders included)."""
    customer = Customer.objects.select_for_update().filter(pk=customer_id).first()
    if not customer:
        raise CheckoutError("not_found", "Customer not found", status=404)
    orders = list(customer.orders.order_by("number").values_list("number", flat=True))
    name = " ".join(p for p in [customer.first_name, customer.last_name] if p)
    customer.orders.update(customer=None)
    record_audit("customer", str(customer.pk), {
        "entity": "customer",
        "id": str(customer.pk),
        "action": "delete",
        "role": role,
        "actor": actor,
        "timestamp": timezone.now().isoformat(),
        "customer": {"name": name, "email": customer.email or "", "phone": customer.phone},
        "orders": orders,
    })
    customer.delete()
    return {"id": str(customer_id), "orders": orders}


@transaction.atomic
def set_customer_password(customer_id, password: str, *, actor: str, role: str):
    """A new password chosen by staff for a customer who forgot theirs (after
    checking it is really them, on WhatsApp from the number on the account).
    The password itself is never recorded; the audit log notes who set it."""
    customer = Customer.objects.select_for_update().filter(pk=customer_id).first()
    if not customer:
        raise CheckoutError("not_found", "Customer not found", status=404)
    customer.password = make_password(password)
    customer.failed_logins = 0
    customer.locked_until = None
    customer.save(update_fields=["password", "failed_logins", "locked_until"])
    record_audit("customer", str(customer.pk), {
        "entity": "customer",
        "id": str(customer.pk),
        "action": "password",
        "role": role,
        "actor": actor,
        "timestamp": timezone.now().isoformat(),
        "customer": {
            "name": " ".join(p for p in [customer.first_name, customer.last_name] if p),
            "email": customer.email or "",
            "phone": customer.phone,
        },
    })
    return customer


# ---------- Staff lifecycle ----------
TRANSITIONS = {
    "awaiting_payment": {"cancelled"},
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"preparing", "cancelled"},
    "preparing": {"shipped", "cancelled"},
    "shipped": {"delivered", "returned"},
    "delivered": {"returned"},
    "cancelled": set(),
    "returned": set(),
}


def restock(order: Order):
    quantities = Counter()
    for variant_id, quantity in order.items.values_list("variant_id", "quantity"):
        if variant_id is not None:
            quantities[variant_id] += quantity
    changed = []
    for variant in Variant.objects.select_for_update().filter(pk__in=quantities).order_by("pk"):
        if tracked(variant):
            variant.inventory += quantities[variant.id]
            variant.save(update_fields=["inventory"])
            changed.append(variant.product_id)
    touch(changed)


def apply_status(order, status, *, actor, role="", note=""):
    if status not in TRANSITIONS.get(order.status, set()):
        raise CheckoutError(
            "transition", f"Cannot change an order from {order.status} to {status}", status=409
        )
    before = order.status
    order.status = status
    order.save(update_fields=["status", "updated_at"])
    # Cancelled or returned goods go back into stock.
    if status in ("cancelled", "returned"):
        restock(order)
    event(order, "status", actor=actor, role=role, before=before, after=status, note=note[:1000])
    return order


def check_order_version(order, version):
    if version != order.updated_at.isoformat():
        raise CheckoutError("order_changed", "The order changed. Reload it and try again", status=409)


@transaction.atomic
def change_status(order_number: int, status: str, *, actor: str, role: str, note="", version=None):
    order = Order.objects.select_for_update().filter(number=order_number).first()
    if not order:
        raise CheckoutError("not_found", "Order not found", status=404)
    if version is not None:
        check_order_version(order, version)
    if order.status == Order.Status.AWAITING_PAYMENT or (
        status == Order.Status.CANCELLED and order.payment_method == CARD_METHOD
        and order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.PARTIALLY_REFUNDED)
    ):
        raise CheckoutError("online_payment", "Review the online payment before changing this order", status=409)
    return apply_status(order, status, actor=actor, role=role, note=note)


def orders_in_staff_list(queryset):
    return queryset.exclude(status=Order.Status.AWAITING_PAYMENT).exclude(events__kind=ORDER_DELETED)


def _last_archive_kind():
    return Subquery(
        OrderEvent.objects.filter(order=OuterRef("pk"), kind__in=(ORDER_ARCHIVED, ORDER_RESTORED))
        .order_by("-created_at", "-pk").values("kind")[:1]
    )


def archived_order_ids():
    """Orders whose latest archive event hides them."""
    return Order.objects.annotate(_archive=_last_archive_kind()).filter(
        _archive=ORDER_ARCHIVED
    ).values("pk")


def is_archived(order):
    """From the order's events: True when it is hidden in the archive."""
    marks = [e for e in order.events.all() if e.kind in (ORDER_ARCHIVED, ORDER_RESTORED)]
    if not marks:
        return False
    return max(marks, key=lambda e: (e.created_at, e.pk)).kind == ORDER_ARCHIVED


# Orders that left the store can no longer be deleted (record a return instead).
NOT_DELETABLE = {Order.Status.SHIPPED, Order.Status.DELIVERED, Order.Status.RETURNED}
# Finished orders can be archived instead.
ARCHIVABLE = {Order.Status.DELIVERED, Order.Status.RETURNED}


@transaction.atomic
def archive_order(order_number: int, archive: bool, *, actor: str, role: str):
    """Hides a delivered or returned order from the active orders list, or
    brings it back. Only an archive event is recorded."""
    order = Order.objects.select_for_update().filter(number=order_number).first()
    if not order or order.events.filter(kind=ORDER_DELETED).exists():
        raise CheckoutError("not_found", "Order not found", status=404)
    if archive and order.status not in ARCHIVABLE:
        raise CheckoutError(
            "not_archivable", "Only delivered or returned orders can be archived", status=409
        )
    if is_archived(order) != archive:
        event(order, ORDER_ARCHIVED if archive else ORDER_RESTORED, actor=actor, role=role)
    return order
STORE_CANCEL_NOTE = "Cancelled by the store (order deleted)"


def cancel_deleted_order(order, *, actor: str, role: str, note: str = STORE_CANCEL_NOTE):
    """Cancels an open order the store deleted. The status change returns the
    stock once (a cancelled order has no further transitions, so it can never
    be restocked twice); payments and their history are left as recorded."""
    if order.status in (Order.Status.PENDING, Order.Status.CONFIRMED, Order.Status.PREPARING):
        apply_status(order, Order.Status.CANCELLED, actor=actor, role=role, note=note)
        return True
    return False


@transaction.atomic
def delete_order_from_staff_list(order_number: int, *, actor: str, role: str):
    """Super Admin deletes an order before it ships: the order is cancelled by
    the store (stock back, out of the sales figures, shown to the customer as
    cancelled by the store) and leaves the active orders list. Nothing is
    removed from the database: items, payments and events stay."""
    order = Order.objects.select_for_update().filter(number=order_number).first()
    if not order:
        raise CheckoutError("not_found", "Order not found", status=404)
    if order.payment_method == CARD_METHOD and (
        order.status == Order.Status.AWAITING_PAYMENT
        or order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.PARTIALLY_REFUNDED)
    ):
        raise CheckoutError("not_deletable", "Review the online payment before deleting this order", status=409)
    if order.status in NOT_DELETABLE:
        raise CheckoutError(
            "not_deletable", "Shipped, delivered or returned orders cannot be deleted", status=409
        )
    cancel_deleted_order(order, actor=actor, role=role)
    if not order.events.filter(kind=ORDER_DELETED).exists():
        event(order, ORDER_DELETED, actor=actor, role=role)
    return order


def cancelled_by(order):
    """'store' or 'customer' for a cancelled order (from its last status
    change), else None."""
    if order.status != Order.Status.CANCELLED:
        return None
    changes = [e for e in order.events.all() if e.kind == "status" and e.after == Order.Status.CANCELLED]
    if not changes:
        return "store"
    last = max(changes, key=lambda e: (e.created_at, e.pk))
    return "customer" if last.actor.startswith("customer:") else "store"


def customer_order_actions(order):
    unpaid_store_order = (
        order.source == Source.STORE
        and order.payment_method == "cod"
        and order.payment_status == Order.PaymentStatus.UNPAID
    )
    # Like the big stores: the customer may change or cancel the order until
    # it ships. From "shipped" on, only staff change it.
    before_shipping = order.status in (
        Order.Status.PENDING, Order.Status.CONFIRMED, Order.Status.PREPARING,
    ) and not any(e.kind == ORDER_DELETED for e in order.events.all())
    return {"edit": unpaid_store_order and before_shipping, "cancel": unpaid_store_order and before_shipping}


def amend_order_items(order, requested):
    if not isinstance(requested, list) or not 0 < len(requested) <= MAX_LINES:
        raise CheckoutError("items", "An order needs at least one valid item")
    existing = {item.pk: item for item in order.items.order_by("pk")}
    retained = {}
    added = []
    for entry in requested:
        if not isinstance(entry, dict):
            raise CheckoutError("items", "Invalid order item")
        quantity = entry.get("quantity")
        if type(quantity) is not int or not 1 <= quantity <= MAX_QUANTITY:
            raise CheckoutError("quantity", "Invalid quantity")
        if "id" in entry:
            item_id = entry["id"]
            if type(item_id) is not int or item_id not in existing or item_id in retained:
                raise CheckoutError("items", "Invalid order item")
            retained[item_id] = quantity
        else:
            variant_id = entry.get("variantId")
            if not isinstance(variant_id, str) or not variant_id or len(variant_id) > 100:
                raise CheckoutError("items", "Invalid product option")
            added.append((variant_id, quantity))

    if not added and retained == {key: item.quantity for key, item in existing.items()}:
        return False

    deltas = Counter()
    needs_purchase_check = set()
    for item_id, item in existing.items():
        delta = retained.get(item_id, 0) - item.quantity
        if delta:
            deltas[item.variant_id] += delta
        if delta > 0:
            needs_purchase_check.add(item.variant_id)
    for variant_id, quantity in added:
        deltas[variant_id] += quantity
        needs_purchase_check.add(variant_id)
    variants = {
        variant.id: variant
        for variant in Variant.objects.select_for_update(of=("self",)).select_related("product").defer("product__source")
        .filter(pk__in=deltas).order_by("pk")
    }
    for variant_id in needs_purchase_check:
        variant = variants.get(variant_id)
        if not variant or not variant.product.is_public or variant.incomplete or variant.price <= 0:
            raise CheckoutError("unavailable", "A product is no longer available", status=409, variantId=variant_id)
        if limited(variant) and deltas[variant_id] > max(0, variant.inventory):
            raise CheckoutError("stock", "Not enough stock", status=409, variantId=variant_id)

    final = []
    repriced = []
    for item_id, quantity in retained.items():
        item = existing[item_id]
        variant = variants.get(item.variant_id)
        if quantity > item.quantity and variant and variant.price != item.unit_price:
            # Owner rule (20 December 2026): units added after a price change
            # cost the current price. The bought units keep theirs, so the
            # extra units become their own line with the same personalization.
            repriced.append(snapshot_item(order, variant, quantity - item.quantity, item.customization))
            quantity = item.quantity
        if item.quantity != quantity:
            item.quantity = quantity
            item.line_total = (item.unit_price + item.customization_charge) * quantity
            item.save(update_fields=["quantity", "line_total"])
        final.append(item)
    order.items.filter(pk__in=existing.keys() - retained.keys()).delete()
    new_items = repriced + [snapshot_item(order, variants[variant_id], quantity) for variant_id, quantity in added]
    order.items.bulk_create(new_items)
    final.extend(new_items)

    changed = []
    for variant_id, delta in deltas.items():
        variant = variants.get(variant_id)
        if delta and variant and tracked(variant):
            variant.inventory -= delta
            variant.save(update_fields=["inventory"])
            changed.append(variant.product_id)
    touch(changed)
    order.subtotal = sum((item.unit_price * item.quantity for item in final), Decimal(0))
    order.customization_total = sum((item.customization_charge * item.quantity for item in final), Decimal(0))
    order.total = order.subtotal + order.customization_total
    order.payments.filter(kind="payment", status="pending", method=order.payment_method).update(amount=order.total)
    return True


@transaction.atomic
def manage_customer_order(customer, number, payload):
    order = Order.objects.select_for_update().filter(customer=customer, number=number).first()
    if not order:
        raise CheckoutError("not_found", "Order not found", status=404)
    action = payload.get("action")
    if action not in ("edit", "cancel", "hide"):
        raise CheckoutError("invalid", "Unknown order action")
    if action == "hide":
        if order.status != Order.Status.CANCELLED:
            raise CheckoutError("order_locked", "Only cancelled orders can be removed", status=409)
        if not order.events.filter(kind=CUSTOMER_HIDDEN).exists():
            event(order, CUSTOMER_HIDDEN, actor=f"customer:{customer.id}")
        return order
    # A repeated cancel by the customer is harmless (no second restock); an
    # order the store cancelled stays locked.
    if action == "cancel" and order.status == Order.Status.CANCELLED and cancelled_by(order) == "customer":
        return order
    if not customer_order_actions(order)[action]:
        raise CheckoutError("order_locked", "This order is no longer eligible for this action", status=409)
    check_order_version(order, payload.get("version"))
    actor = f"customer:{customer.id}"
    if action == "cancel":
        return apply_status(order, Order.Status.CANCELLED, actor=actor)
    if "address" not in payload and "items" not in payload:
        raise CheckoutError("invalid", "Provide an order change")
    updates = []
    if "address" in payload:
        address = address_snapshot(customer, payload["address"])
        if address != order.shipping_address:
            order.shipping_address = address
            order.contact = {**order.contact, "phone": address["phone"]}
            updates.extend(("shipping_address", "contact"))
            event(order, "delivery_edited", actor=actor)
    previous_total = order.total
    if "items" in payload and amend_order_items(order, payload["items"]):
        updates.extend(("subtotal", "customization_total", "total"))
        event(order, "items_edited", actor=actor, before=str(previous_total), after=str(order.total))
    if updates:
        order.save(update_fields=[*updates, "updated_at"])
    return order


@transaction.atomic
def mark_paid(order_number: int, *, actor: str, role: str, reference="", version=None):
    order = Order.objects.select_for_update().filter(number=order_number).first()
    if not order:
        raise CheckoutError("not_found", "Order not found", status=404)
    if version is not None:
        check_order_version(order, version)
    if order.payment_method == CARD_METHOD:
        raise CheckoutError("online_payment", "Paymob confirms card payments", status=409)
    if order.payment_status == "paid":
        raise CheckoutError("transition", "The order is already paid", status=409)
    if order.status in ("cancelled",):
        raise CheckoutError("transition", "A cancelled order cannot be paid", status=409)
    now = timezone.now()
    payment = order.payments.filter(kind="payment", status="pending").first()
    if payment:
        payment.status = "succeeded"
        payment.reference = reference[:200]
        payment.save(update_fields=["status", "reference"])
    else:
        Payment.objects.create(
            order=order, kind="payment", status="succeeded", method=order.payment_method,
            amount=order.total, reference=reference[:200], created_at=now,
        )
    before = order.payment_status
    order.payment_status = "paid"
    order.save(update_fields=["payment_status", "updated_at"])
    event(order, "payment", actor=actor, role=role, before=before, after="paid", note=reference[:200])
    return order
