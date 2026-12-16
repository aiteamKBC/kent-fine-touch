"""Saved bag and wishlist for signed-in customers."""

import json

from django.db.models import Max
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from catalog.records import iso
from kent.permissions import IsCustomer, require

from .models import Customer, Order, SavedBag
from .paymob_gateway import CARD_METHOD
from .services import orders_in_staff_list

MAX_LINES = 50
MAX_WISHLIST = 200
MAX_BYTES = 2 * 1024 * 1024  # a cart may carry one or two small logos
PERSONAL_KEYS = {"name", "text", "instructions", "logo"}


def clean_cart(raw):
    """Keeps only well-formed lines in the storefront format."""
    if not isinstance(raw, list):
        return None
    lines, seen = [], set()
    for line in raw[:MAX_LINES]:
        if not isinstance(line, dict):
            return None
        key, product, variant = line.get("key"), line.get("productId"), line.get("variantId")
        quantity = line.get("quantity")
        personal = line.get("personalization") or {}
        if not (
            isinstance(key, str) and 0 < len(key) <= 3000 and key not in seen
            and isinstance(product, str) and 0 < len(product) <= 100
            and isinstance(variant, str) and 0 < len(variant) <= 100
            and isinstance(quantity, int) and 1 <= quantity <= 99
            and isinstance(personal, dict)
            and set(personal) <= PERSONAL_KEYS
            and all(isinstance(v, str) for v in personal.values())
        ):
            return None
        seen.add(key)
        lines.append({"key": key, "productId": product, "variantId": variant,
                      "quantity": quantity, "personalization": personal})
    return lines


def clean_wishlist(raw):
    if not isinstance(raw, list) or not all(isinstance(i, str) and 0 < len(i) <= 100 for i in raw):
        return None
    return list(dict.fromkeys(raw))[:MAX_WISHLIST]


@api_view(["GET", "PUT"])
@permission_classes([AllowAny])
def saved_bag(request):
    if not getattr(request.user, "customer_id", None) and request.method == "GET" and request.headers.get("X-Kent-Guest-Ok") == "1":
        # A visitor who is not signed in: nothing saved (the bag stays in
        # their browser). Asked on every page, so not an error.
        return Response(status=204)
    IsCustomer().has_permission(request, None)
    customer = Customer.objects.filter(pk=request.user.customer_id, is_active=True).first()
    if not customer:
        return Response({"error": "Signed out / تم تسجيل الخروج", "code": "signed_out"}, status=401)
    bag, _ = SavedBag.objects.get_or_create(customer=customer)
    if request.method == "PUT":
        if len(json.dumps(request.data, ensure_ascii=False).encode()) > MAX_BYTES:
            return Response({"error": "The bag is too large / السلة كبيرة جدًا", "code": "too_large"}, status=413)
        data = request.data if isinstance(request.data, dict) else {}
        cart, wishlist = clean_cart(data.get("cart")), clean_wishlist(data.get("wishlist"))
        if cart is None or wishlist is None:
            return Response({"error": "Invalid bag / سلة غير صالحة", "code": "invalid"}, status=400)
        bag.cart, bag.wishlist = cart, wishlist
        bag.save()
    return Response({"cart": bag.cart, "wishlist": bag.wishlist, "updatedAt": iso(bag.updated_at)})


@api_view(["GET"])
@permission_classes([require("orders:read")])
def orders_summary(request):
    """Small payload for the admin's new-order alert (polled)."""
    pending = orders_in_staff_list(Order.objects.filter(status=Order.Status.PENDING))
    latest = Order.objects.exclude(payment_method=CARD_METHOD).aggregate(n=Max("number"))["n"]
    return Response({"pending": pending.count(), "latestNumber": latest})
