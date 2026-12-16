"""Storefront data for the React interface: only visible products, through
the explicit allow-lists in presentation.py, with the image addresses
browsers load.
"""

import re
import threading

from django.middleware.gzip import GZipMiddleware
from django.utils.decorators import decorator_from_middleware
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from files.storage import media_index

from . import presentation as p
from .models import CollectionOrder, Product
from .records import to_record

COLLECTIONS = ("office-sets", "accessories", "crystal")
STORE_CATEGORIES = COLLECTIONS
_lock = threading.Lock()
_cache = {"stamp": None, "public": []}


# For large JSON replies only: files and videos are never compressed here.
compressed = decorator_from_middleware(GZipMiddleware)


def products_stamp():
    """Changes whenever any product changes; stock changes count, because an
    order updates its products' updated_at. Every product is compared, not
    only the latest time: of two orders saved together, the one that started
    first can finish last."""
    return tuple(Product.objects.order_by("pk").values_list("pk", "updated_at"))


def public_products():
    """Every visible product as its public projection, with stored (source)
    image addresses. Rebuilt only when a product changes."""
    stamp = products_stamp()
    with _lock:
        if _cache["stamp"] != stamp:
            from .api import products_queryset

            # Without the raw Shopify rows (`source`, several MB in all).
            visible = products_queryset().filter(status="Active").defer("source")
            records = [to_record(x, source="none") for x in visible]
            _cache["public"] = [p.public_product(r) for r in records if p.is_public(r)]
            _cache["stamp"] = stamp
        return _cache["public"]


def collection_ids(visible):
    """Saved collection orders, limited to the visible products (their IDs)."""
    return {
        c.key: [pid for pid in c.product_ids if pid in visible]
        for c in CollectionOrder.objects.filter(key__in=COLLECTIONS)
    }


def cards(index=None):
    index = media_index() if index is None else index
    return [p.deliver(p.card_product(x), index) for x in public_products()]


@compressed
@api_view(["GET"])
@permission_classes([AllowAny])
def catalog(request):
    """All visible products as cards, and the saved collection orders (the
    catalog, category and search pages sort and filter in the browser)."""
    products = cards()
    return Response({"products": products, "collections": collection_ids({c["id"] for c in products})})


@api_view(["GET"])
@permission_classes([AllowAny])
def cards_by_ids(request):
    """Cards for the bag and the wishlist (?ids=a,b, at most 100)."""
    ids = [x for x in request.query_params.get("ids", "").split(",") if x]
    if len(ids) > 100 or not all(re.fullmatch(r"[\w-]{1,100}", x) for x in ids):
        return Response({"error": "Invalid request / طلب غير صالح", "code": "invalid"}, status=400)
    wanted = set(ids)
    return Response({"products": [c for c in cards() if c["id"] in wanted]})


@api_view(["GET"])
@permission_classes([AllowAny])
def home(request):
    """Home page: category tiles, the first eight office sets in their saved
    order, review screenshots and the video section."""
    from .home_video import storefront_payload as video_payload
    from .reviews import storefront_payload as reviews_payload

    all_cards = cards()
    categories = {}
    for category in STORE_CATEGORIES:
        inside = [c for c in all_cards if c["category"] == category]
        categories[category] = {"image": inside[0]["image"]["url"] if inside and inside[0]["image"] else None,
                                "count": len(inside)}
    orders = collection_ids({c["id"] for c in all_cards})
    featured = p.apply_order([c for c in all_cards if c["category"] == "office-sets"], orders.get("office-sets"))[:8]
    return Response({
        "categories": categories,
        "featured": featured,
        "reviews": reviews_payload(),
        "video": video_payload(),
    })


def product_page(product, locale, index=None):
    """Everything a product page shows, in the shape its React view needs."""
    index = media_index() if index is None else index
    page = {"product": p.deliver(product, index)}
    if product["category"] == "office-sets":
        copy = p.office_public_copy(product)
        gallery = p.office_gallery(product)
        page["office"] = {
            "title": copy["title"],
            "description": copy["description"],
            "gallery": {k: [{**i, "url": p.deliver_url(i["url"], index)} for i in v] for k, v in gallery.items()},
            "contents": p.office_contents(product),
            "woodConfirmed": p.office_wood_confirmed(product),
        }
    elif product["category"] in ("accessories", "crystal"):
        gallery = p.detail_gallery(product)
        page["detail"] = {
            "gallery": {k: [{**i, "url": p.deliver_url(i["url"], index)} for i in v] for k, v in gallery.items()},
            "content": p.detail_copy(product, locale),
        }
    if product["category"] != "review":
        page["related"] = [
            c for c in cards(index) if c["category"] == product["category"] and c["id"] != product["id"]
        ][:4]
    else:
        page["related"] = []
    return page


def public_by_handle(handle):
    return next((x for x in public_products() if x["handle"] == handle), None)


@api_view(["GET"])
@permission_classes([AllowAny])
def product(request, handle):
    """A visible product's page. Hidden, deleted or unknown handles: 404."""
    found = public_by_handle(handle)
    if not found:
        return Response({"error": "Product not found / المنتج غير موجود", "code": "not_found"}, status=404)
    locale = "en" if request.query_params.get("locale") == "en" else "ar"
    return Response(product_page(found, locale))


# ---------- Adding products to an order (signed-in customers) ----------
from kent.permissions import IsCustomer  # noqa: E402

PICKER_PAGE = 12


@api_view(["GET"])
@permission_classes([IsCustomer])
def order_items(request):
    """Products a customer can add while editing an order: in stock, by
    category and Arabic title search, highest price first, 12 at a time."""
    category = request.query_params.get("category") or "all"
    try:
        offset = int(request.query_params.get("offset", "0"))
    except ValueError:
        offset = -1
    if (category != "all" and category not in p.CATEGORY_KEYS) or offset < 0:
        return Response({"code": "invalid"}, status=400)
    query = p.normalize_lookup(request.query_params.get("q", "")[:100])
    terms = query.split(" ") if query else []
    matches = []
    for card in cards():
        if category != "all" and card["category"] != category:
            continue
        if not any(p.available(v) for v in card["variants"]):
            continue
        title = p.normalize_lookup(p.localized(card["title"], "ar"))
        if all(term in title for term in terms):
            matches.append({**card, "variants": [v for v in card["variants"] if p.available(v)]})
    matches = p.by_price_high(matches)
    page = matches[offset:offset + PICKER_PAGE]
    following = offset + len(page)
    return Response({"products": page, "nextOffset": following if following < len(matches) else None})


@api_view(["GET"])
@permission_classes([IsCustomer])
def order_item_detail(request):
    """A short preview of one product, shown before adding it to an order."""
    handle = request.query_params.get("handle", "").strip()
    product = public_by_handle(handle) if handle else None
    if not product:
        return Response({"code": "not_found"}, status=404)
    index = media_index()
    office = product["category"] == "office-sets"
    copy = p.office_public_copy(product) if office else None
    gallery = p.office_gallery(product) if office else p.detail_gallery(product)
    preview = {
        "title": p.localized(copy["title"] if copy else product["title"], "ar"),
        "gallery": {k: [{**i, "url": p.deliver_url(i["url"], index)} for i in v] for k, v in gallery.items()},
        "description": (p.localized(copy["description"], "ar") or "وصف هذا الطقم قيد المراجعة.") if copy else "",
        "contents": [p.localized(item, "ar") for item in p.office_contents(product)] if office else None,
        "specifications": [{"label": "الخامة", "value": "خشب"}] if office and p.office_wood_confirmed(product) else [],
        "variants": [v for v in p.card_product(product)["variants"] if p.available(v)],
    }
    if product["category"] in ("crystal", "accessories"):
        details = p.detail_copy(product, "ar")
        preview["description"] = details["description"]
        preview["specifications"] = details["specifications"]
    if product["category"] == "review":
        preview["description"] = p.plain_text(p.localized(product["description"], "ar"), float("inf"))
        preview["specifications"] = [
            {"label": p.product_label(label, "ar"), "value": value} for label, value in product["attributes"].items()
        ]
    return Response(preview)
