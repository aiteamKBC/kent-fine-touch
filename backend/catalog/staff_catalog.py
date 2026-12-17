"""The admin's products and collections.

Staff see every product that is not deleted, Hidden included, as an explicit
allow-list: private import rows never leave the server.
"""

import hashlib
import json
import re
import threading
import uuid

import nh3
from django.db import transaction
from django.db.models import F
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from files.storage import media_index, storage_for
from kent.permissions import require

from . import presentation as p
from .api import products_queryset, save_product
from .models import CollectionOrder, Product, Variant
from .records import to_record
from .storefront import compressed, products_stamp

COLLECTIONS = ("office-sets", "accessories", "crystal")
UPLOAD_URL = re.compile(r"^/uploads/([a-f0-9]{64}\.(?:jpg|png|webp))$")
IMAGE_URL = re.compile(r"^(https://.+|/media/[a-f0-9]+\.(jpg|png|webp|gif|avif)|/uploads/[a-f0-9]{64}\.(jpg|png|webp))$")
ORPHAN_AGE = 24 * 60 * 60


def error(message, http, **extra):
    return Response({"error": message, **extra}, status=http)


_lock = threading.Lock()
_cache = {"stamp": None, "records": []}


def current_records():
    """Every product that is not deleted, for showing only (do not change
    them). Read again only when a product changed: the dashboard asks for
    them twice each time it opens."""
    stamp = products_stamp()
    with _lock:
        if _cache["stamp"] != stamp:
            _cache["records"] = [r for r in all_records() if not r.get("deletedAt")]
            _cache["stamp"] = stamp
        return _cache["records"]


def all_records():
    """Every product, with only the two fields of its Shopify source that the
    dashboard shows: the raw rows are several MB and stay in the database."""
    products = products_queryset().defer("source").annotate(
        source_status=F("source__status"), source_imported_at=F("source__importedAt"),
    )
    records = []
    for product in products:
        record = to_record(product, source="none")
        if product.source_status or product.source_imported_at:
            record["source"] = {"status": product.source_status, "importedAt": product.source_imported_at}
        records.append(record)
    return records


# ---------- Reading ----------
def product_version(record):
    """Changes whenever the stored product changes, apart from stock (which
    orders change all the time; stock edits are applied as a difference)."""
    plain = {**record, "variants": [{k: v for k, v in variant.items() if k != "inventory"}
                                    for variant in record["variants"]]}
    plain.pop("source", None)
    text = json.dumps(plain, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def admin_product(record, index):
    product = {
        key: record[key]
        for key in ("id", "handle", "title", "description", "status", "category", "type", "attributes",
                    "tags", "translation", "deletedAt", "customization")
    }
    product["variants"] = [
        {**{k: v[k] for k in ("id", "options", "sku", "price", "inventory", "tracker", "policy", "image", "incomplete")},
         # The stock the editor opened with: a save applies only its change.
         "stockBase": v["inventory"]}
        for v in record["variants"]
    ]
    product["version"] = product_version(record)
    source = record.get("source")
    product["origin"] = (
        {"system": "shopify", "status": source.get("status"), "importedAt": source.get("importedAt")}
        if source else None
    )
    product["images"] = p.with_kinds(record["images"])
    previews = {}
    for url in [i["url"] for i in record["images"]] + [v["image"] for v in record["variants"]]:
        if url:
            thumb = p.thumbnail_url(url, index)
            if thumb != url:
                previews[url] = thumb
    product["previews"] = previews
    if record["category"] == "office-sets":
        product["officeSetFields"] = {
            "descriptionAr": p.office_public_copy(record)["description"]["ar"],
            "contentsAr": [item["ar"] for item in p.office_contents(record)],
        }
    return product


@compressed
@api_view(["GET"])
@permission_classes([require("products:read", sign_in_first=True)])
def catalog(request):
    index = media_index()
    return Response({"products": [admin_product(r, index) for r in current_records()]})


def admin_collections():
    """Each collection in its storefront order: the saved order first, then
    products added since, highest price first. Hidden products are included
    (staff only); deleted products are not."""
    records = current_records()
    orders = {c.key: c for c in CollectionOrder.objects.filter(key__in=COLLECTIONS)}
    index = media_index()

    def lowest(record):
        prices = [v["price"] for v in record["variants"] if v["price"] > 0]
        return min(prices) if prices else None

    result = []
    for key in COLLECTIONS:
        members = [r for r in records if r["category"] == key]
        saved = orders.get(key)
        rank = {pid: n for n, pid in enumerate(saved.product_ids if saved else [])}
        ordered = sorted((r for r in members if r["id"] in rank), key=lambda r: rank[r["id"]])
        ordered += sorted(
            (r for r in members if r["id"] not in rank),
            key=lambda r: -(lowest(r) if lowest(r) is not None else -1),
        )
        items = []
        for r in ordered:
            main = p.main_image(p.with_kinds(r["images"]))
            items.append({
                "id": r["id"], "title": r["title"], "status": r["status"], "price": lowest(r),
                "image": p.thumbnail_url(main["url"], index) if main else None,
            })
        result.append({
            "key": key,
            "items": items,
            "saved": {"updatedAt": saved.updated_at.isoformat().replace("+00:00", "Z"),
                      "updatedBy": saved.updated_by} if saved else None,
        })
    return result


@api_view(["GET"])
@permission_classes([require("products:read", sign_in_first=True)])
def collections(request):
    return Response({"collections": admin_collections()})


# ---------- Saving ----------
def sanitize(submitted, current):
    """Description HTML: unchanged text is kept; changed text keeps only
    plain formatting tags, with no attributes at all."""
    if submitted == current:
        return current
    return nh3.clean(submitted, tags=SAFE_TAGS, attributes={}, link_rel=None)


# The tags and attributes allowed in product descriptions (the defaults of
# sanitize-html, which earlier stored descriptions were cleaned with).
SAFE_TAGS = {
    "address", "article", "aside", "footer", "header", "h1", "h2", "h3", "h4", "h5", "h6", "hgroup",
    "main", "nav", "section", "blockquote", "dd", "div", "dl", "dt", "figcaption", "figure", "hr", "li",
    "main", "ol", "p", "pre", "ul", "a", "abbr", "b", "bdi", "bdo", "br", "cite", "code", "data", "dfn",
    "em", "i", "kbd", "mark", "q", "rb", "rp", "rt", "rtc", "ruby", "s", "samp", "small", "span", "strong",
    "sub", "sup", "time", "u", "var", "wbr", "caption", "col", "colgroup", "table", "tbody", "td", "tfoot",
    "th", "thead", "tr",
}


HANDLE = re.compile(r"^[\w-]+$")


def _str(value, low=0, high=None, strip=False):
    if not isinstance(value, str):
        raise ValueError
    text = value.strip() if strip else value
    if len(text) < low or (high is not None and len(text) > high):
        raise ValueError
    return text


def _int(value, low=None, high=None):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value):
        raise ValueError
    if (low is not None and value < low) or (high is not None and value > high):
        raise ValueError
    return value


def _num(value, low=None, high=None):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or value in (float("inf"), float("-inf")):
        raise ValueError
    if (low is not None and value < low) or (high is not None and value > high):
        raise ValueError
    return value


def _bool(value):
    if not isinstance(value, bool):
        raise ValueError
    return value


def _list(value, high, low=0):
    if not isinstance(value, list) or not low <= len(value) <= high:
        raise ValueError
    return value


def _dict(value):
    if not isinstance(value, dict):
        raise ValueError
    return value


def _bilingual(value):
    value = _dict(value)
    return {"ar": _str(value.get("ar"), high=60000), "en": _str(value.get("en"), high=60000)}


def _image(value):
    value = _dict(value)
    url = _str(value.get("url"), high=2000)
    if not IMAGE_URL.match(url):
        raise ValueError
    image = {"url": url, "alt": _str(value.get("alt"), high=400), "position": _int(value.get("position"), 0)}
    if value.get("kind") is not None:
        if value["kind"] not in ("product", "dimensions"):
            raise ValueError
        image["kind"] = value["kind"]
    return image


def _variant(value):
    value = _dict(value)
    if value.get("policy") not in ("deny", "continue"):
        raise ValueError
    return {
        "id": _str(value.get("id"), 1, 100),
        "sku": _str(value.get("sku"), high=100),
        "options": [
            {"name": _str(_dict(o).get("name"), 1, 100), "value": _str(o.get("value"), 1, 300)}
            for o in _list(value.get("options"), 3)
        ],
        "price": _num(value.get("price"), 0),
        "inventory": _int(value.get("inventory")),
        "tracker": _str(value.get("tracker"), high=100),
        "policy": value["policy"],
        "image": _str(value.get("image"), high=2000),
        "incomplete": _bool(value.get("incomplete")),
    }


def _customization(value):
    value = _dict(value)
    return {
        **{key: _bool(value.get(key)) for key in ("enabled", "name", "text", "logo", "instructions")},
        "limit": _int(value.get("limit"), 1, 500),
        "charge": _num(value.get("charge"), 0, 100000),
        "preparation": _bilingual(value.get("preparation")),
    }


def check_input(raw):
    """The product form's checks:
    the cleaned fields with unknown keys dropped, or None when invalid."""
    try:
        title = _bilingual(raw.get("title"))
        if not title["ar"].strip():
            raise ValueError
        value = {
            "title": title,
            "description": _bilingual(raw.get("description")),
            "handle": _str(raw.get("handle"), 1, 300),
            "images": [_image(i) for i in _list(raw.get("images"), 100)],
            "attributes": {
                _str(k, high=100): _str(v, high=3000) for k, v in _dict(raw.get("attributes")).items()
            },
            "variants": [_variant(v) for v in _list(raw.get("variants"), 200, 1)],
            "customization": _customization(raw.get("customization")),
        }
        if not HANDLE.match(value["handle"]):
            raise ValueError
        if raw.get("category") not in ("office-sets", "accessories", "crystal", "review"):
            raise ValueError
        value["category"] = raw["category"]
        if raw.get("status") is not None:
            if raw["status"] not in ("Active", "Hidden"):
                raise ValueError
            value["status"] = raw["status"]
        if raw.get("officeSetCopy") is not None:
            copy = _dict(raw["officeSetCopy"])
            value["officeSetCopy"] = {}
            if copy.get("descriptionAr") is not None:
                value["officeSetCopy"]["descriptionAr"] = _str(copy["descriptionAr"], high=6000, strip=True)
            if copy.get("contentsAr") is not None:
                value["officeSetCopy"]["contentsAr"] = [
                    _str(i, 1, 200, strip=True) for i in _list(copy["contentsAr"], 100)
                ]
    except (ValueError, AttributeError, TypeError):
        return None
    return value


def missing_uploads(urls):
    storage = storage_for("uploads")
    return [u for u in set(urls) if (m := UPLOAD_URL.match(u or "")) and not storage.exists(m[1])]


def release_uploads(urls):
    """Deletes uploaded files no product record references any more (Hidden
    and deleted products included, so history stays restorable). Uploads no
    product has used for a day (an editor closed without saving) go too.
    Imported Shopify photos are never touched."""
    import time

    storage = storage_for("uploads")
    used = set()
    for record in all_records():
        used.update(i["url"] for i in record["images"])
        used.update(v["image"] for v in record["variants"])
    stale = [f"/uploads/{f['name']}" for f in storage.list() if time.time() - f["modified"] > ORPHAN_AGE]
    removed = []
    for url in dict.fromkeys(list(urls) + stale):
        match = UPLOAD_URL.match(url or "")
        if match and url not in used:
            storage.remove(match[1])
            removed.append(url)
    return removed


def apply_stock_changes(raw, value):
    """A stock edit is applied as a difference to the stock saved now, so
    orders placed while the editor was open are not undone."""
    sent = [v for v in raw.get("variants") or [] if isinstance(v, dict)]
    bases = {v.get("id"): v.get("stockBase") for v in sent}
    current = dict(
        Variant.objects.select_for_update()
        .filter(pk__in=[v["id"] for v in value["variants"] if v.get("id")])
        .values_list("pk", "inventory")
    )
    for variant in value["variants"]:
        base = bases.get(variant.get("id"))
        if variant.get("id") in current and isinstance(base, int) and not isinstance(base, bool):
            variant["inventory"] = current[variant["id"]] + (variant["inventory"] - base)


@api_view(["POST"])
@permission_classes([require("products:write")])
@transaction.atomic
def save(request):
    """Creates, updates or deletes (soft) a product from the admin editor."""
    raw = request.data
    if not isinstance(raw, dict):
        return error("Invalid request / طلب غير صالح", 400)
    if "action" in raw and raw["action"] != "delete":
        return error("Unknown action / إجراء غير معروف", 400)
    product_id = raw.get("id")
    if product_id is not None and (not isinstance(product_id, str) or not product_id):
        return error("Invalid product ID / معرّف منتج غير صالح", 400)
    # Locked, so two saves of one product are checked against the version one after the other.
    found = products_queryset().select_for_update().filter(pk=product_id).first() if product_id else None
    if product_id and not found:
        return error("Product not found / المنتج غير موجود", 404)
    existing = to_record(found, source="none") if found else None
    if existing and existing.get("deletedAt"):
        return error("Product was deleted and cannot be modified / المنتج محذوف ولا يمكن تعديله", 409)
    version = raw.get("version")
    if existing and raw.get("action") != "delete" and isinstance(version, str) and version != product_version(existing):
        return error(
            "This product was changed after you opened it. Reload, then make your change again. / "
            "تغيّر هذا المنتج بعد فتحه. أعد تحميل الصفحة ثم أعد تعديلك.", 409, code="stale",
        )

    if raw.get("action") == "delete":
        if set(raw) != {"id", "action"} or not existing:
            return error(
                "A delete request must contain only the product ID and action. / "
                "طلب الحذف يجب أن يحتوي على معرّف المنتج والإجراء فقط.", 400,
            )
        reply = save_product(request, existing["id"], {"action": "delete", "product": existing})
        return Response({"ok": True}) if reply.status_code == 200 else _backend_error(reply)

    value = check_input(raw)
    if value is None:
        return error(
            "Check product details, prices, inventory and image URLs. / "
            "راجع بيانات المنتج والأسعار والمخزون وروابط الصور.", 400,
        )
    others = Product.objects.exclude(pk=existing["id"]) if existing else Product.objects.all()
    if others.filter(handle=value.get("handle")).exists():
        return error("Handle already exists / رابط المنتج مستخدم بالفعل", 409)
    variant_ids = [v.get("id") for v in value["variants"] if isinstance(v, dict)]
    if len(set(variant_ids)) != len(variant_ids):
        return error("Duplicate variant IDs / معرّفات متغيرات مكررة", 400)
    urls = [i["url"] for i in value["images"]] + [v.get("image", "") for v in value["variants"] if isinstance(v, dict)]
    if missing_uploads(urls):
        return error("An uploaded image is missing. Upload it again. / صورة مرفوعة غير موجودة. ارفعها مرة أخرى.", 400)
    if len({i["url"] for i in value["images"]}) != len(value["images"]):
        return error("Duplicate images / صور مكررة", 400)

    description = value.get("description") if isinstance(value.get("description"), dict) else {}
    current = existing["description"] if existing else {}
    description = {
        "ar": sanitize(str(description.get("ar", "")), current.get("ar")),
        "en": sanitize(str(description.get("en", "")), current.get("en")),
    }
    if existing:
        apply_stock_changes(raw, value)
    if not existing:
        # Variant IDs identify cart lines, so they are unique across products:
        # a product copied from another one gets fresh IDs where they collide.
        taken = set(Variant.objects.filter(id__in=variant_ids).values_list("id", flat=True))
        value["variants"] = [
            {**v, "id": f"local_{uuid.uuid4()}"} if v.get("id") in taken else v for v in value["variants"]
        ]
    title_en = value["title"].get("en", "")
    if existing and existing["title"]["en"] == title_en and existing["description"]["en"] == description["en"]:
        translation = existing["translation"]
    else:
        translation = "complete" if title_en and description["en"] else "missing"
    record = {
        **(existing or {}),
        **value,
        "status": value.get("status") or (existing or {}).get("status") or "Active",
        "id": existing["id"] if existing else f"local_{uuid.uuid4()}",
        "type": (existing or {}).get("type") or value.get("category"),
        "tags": (existing or {}).get("tags") or [],
        "translation": translation,
        "deletedAt": None,
        "description": description,
        "images": [p.stored_image(i) for i in value["images"]],
    }
    if "officeSetCopy" in value:
        # An update merges text and list edits with the latest saved values.
        record["officeSetCopy"] = {**((existing or {}).get("officeSetCopy") or {}), **(value["officeSetCopy"] or {})} \
            if existing else value["officeSetCopy"]
    reply = save_product(request, record["id"], {"action": "update" if existing else "create", "product": record})
    if reply.status_code != 200:
        return _backend_error(reply)
    # Uploads this save stopped using, plus uploads the editor added and then
    # dropped. Each is deleted only if no product references it.
    kept = set(urls)
    discarded = [u for u in (raw.get("discardedUploads") or [])[:200] if isinstance(u, str)] \
        if isinstance(raw.get("discardedUploads"), list) else []
    previous = [i["url"] for i in (existing or {}).get("images", [])] + \
               [v["image"] for v in (existing or {}).get("variants", [])]
    transaction.on_commit(lambda: release_uploads([u for u in previous + discarded if u not in kept]))
    return Response({"ok": True, "id": record["id"]})


def _backend_error(reply):
    data = reply.data if isinstance(reply.data, dict) else {}
    return error(data.get("error", "Could not save / تعذر الحفظ"), reply.status_code,
                 **({"fields": data["fields"]} if "fields" in data else {}))
