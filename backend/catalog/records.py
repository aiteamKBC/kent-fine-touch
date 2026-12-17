"""Conversion between database rows and the product record used by the
storefront and administration (the `Product` shape in frontend/src/lib/model.ts).

Keys are camelCase on the wire. Unknown top-level keys are stored in
`Product.extra` and returned unchanged.
"""

import hashlib
import json
from decimal import Decimal

from django.db import transaction
from django.utils.dateparse import parse_datetime

from .models import AuditEntry, Product, ProductImage, Variant

KNOWN_KEYS = {
    "id", "handle", "title", "description", "status", "category", "type",
    "images", "variants", "attributes", "tags", "translation", "deletedAt",
    "customization", "source",
}


def number(value):
    """EGP amount as a JSON number (integers stay integers)."""
    value = Decimal(str(value or 0))
    return int(value) if value == value.to_integral_value() else float(value)


def iso(value):
    if value is None:
        return None
    return value.isoformat().replace("+00:00", "Z")


def to_record(product: Product, *, source="summary"):
    """Product as the shared record. `source`: "none", "summary" or "full"."""
    record = {
        "id": product.id,
        "handle": product.handle,
        "title": {"ar": product.title_ar, "en": product.title_en},
        "description": {"ar": product.description_ar, "en": product.description_en},
        "status": product.status,
        "category": product.category,
        "type": product.type,
        "images": [
            {
                "url": i.url,
                "alt": i.alt,
                "position": i.position,
                **({"kind": i.kind} if i.kind else {}),
            }
            for i in product.images.all()
        ],
        "variants": [
            {
                "id": v.id,
                "options": v.options,
                "sku": v.sku,
                "price": number(v.price),
                "inventory": v.inventory,
                "tracker": v.tracker,
                "policy": v.policy,
                "image": v.image,
                "incomplete": v.incomplete,
            }
            for v in product.variants.all()
        ],
        "attributes": product.attributes,
        "tags": product.tags,
        "translation": product.translation,
        "deletedAt": product.extra.get("__deletedAt") or iso(product.deleted_at),
        "customization": product.customization,
    }
    for key, value in product.extra.items():
        if not key.startswith("__"):
            record[key] = value
    # "none" never touches product.source, which the list queries leave out.
    if source != "none" and product.source:
        record["source"] = (
            product.source
            if source == "full"
            else {k: v for k, v in product.source.items() if k != "rows"}
        )
    return record


VARIANT_FIELDS = [
    "product", "position", "options", "sku", "price", "inventory",
    "tracker", "policy", "image", "incomplete",
]


@transaction.atomic
def save_record(record: dict, *, edited: bool, keep_source=True) -> Product:
    """Creates or replaces a product from a record (variants and images too)."""
    product = Product.objects.filter(pk=record["id"]).first() or Product(pk=record["id"])
    product.handle = record["handle"]
    product.title_ar = record["title"]["ar"]
    product.title_en = record["title"].get("en", "")
    product.description_ar = record.get("description", {}).get("ar", "")
    product.description_en = record.get("description", {}).get("en", "")
    product.status = record["status"]
    product.category = record["category"]
    product.type = record.get("type", "")
    product.attributes = record.get("attributes", {})
    product.tags = record.get("tags", [])
    product.translation = record.get("translation", "missing")
    product.customization = record.get("customization", {})
    deleted = record.get("deletedAt")
    product.deleted_at = parse_datetime(deleted) if deleted else None
    extra = {k: v for k, v in record.items() if k not in KNOWN_KEYS}
    # The exact original timestamp text is kept so records round-trip.
    if deleted:
        extra["__deletedAt"] = deleted
    product.extra = extra
    if "source" in record and not (keep_source and product.source):
        product.source = record["source"]
    product.edited = product.edited or edited
    product.save()
    # Variants are updated in place, never deleted and re-created: order lines
    # point at them (SET_NULL), and a dropped link would stop cancelled or
    # returned orders from putting their stock back.
    variants = [
        Variant(
            id=v["id"],
            product=product,
            position=n,
            options=v.get("options", []),
            sku=v.get("sku", ""),
            price=Decimal(str(v.get("price", 0))),
            inventory=int(v.get("inventory", 0)),
            tracker=v.get("tracker", ""),
            policy=v.get("policy", "deny"),
            image=v.get("image", ""),
            incomplete=bool(v.get("incomplete", False)),
        )
        for n, v in enumerate(record.get("variants", []))
    ]
    product.variants.exclude(pk__in=[v.id for v in variants]).delete()
    existing = set(
        Variant.objects.filter(pk__in=[v.id for v in variants]).values_list("pk", flat=True)
    )
    Variant.objects.bulk_update(
        [v for v in variants if v.id in existing], VARIANT_FIELDS
    )
    Variant.objects.bulk_create([v for v in variants if v.id not in existing])
    product.images.all().delete()
    seen = set()
    images = []
    for i in record.get("images", []):
        if i["url"] in seen:
            continue
        seen.add(i["url"])
        images.append(
            ProductImage(
                product=product,
                url=i["url"],
                alt=i.get("alt", ""),
                position=i.get("position", 0),
                kind=i.get("kind") or None,
            )
        )
    ProductImage.objects.bulk_create(images)
    return product


def fingerprint(entry: dict) -> str:
    return hashlib.sha256(
        json.dumps(entry, sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()


def record_audit(entity: str, entity_id: str, entry: dict) -> bool:
    """Stores one audit entry exactly as given. Returns False if present."""
    stamp = parse_datetime(entry["timestamp"])
    action = entry.get("action") or ("create" if entry.get("before") is None else "update")
    _, created = AuditEntry.objects.get_or_create(
        fingerprint=fingerprint(entry),
        defaults={
            "entity": entity,
            "entity_id": entity_id,
            "action": action,
            "role": entry.get("role", ""),
            "actor": entry.get("actor", ""),
            "timestamp": stamp,
            "payload": entry,
        },
    )
    return created


# ---------- Field-level audit ----------
IGNORED = {"source"}
NESTED = {"title", "description", "customization", "attributes"}


def _same(a, b):
    return json.dumps(a, ensure_ascii=False) == json.dumps(b, ensure_ascii=False)


def diff_records(before, after):
    changes = []
    keys = list(dict.fromkeys([*(before or {}).keys(), *after.keys()]))
    for key in keys:
        if key in IGNORED:
            continue
        a = (before or {}).get(key)
        b = after.get(key)
        if _same(a, b):
            continue
        if key == "variants" and before:
            changes.extend(_diff_variants(before["variants"], after["variants"]))
        elif before and key in NESTED and isinstance(a, dict) and isinstance(b, dict):
            for k in dict.fromkeys([*a.keys(), *b.keys()]):
                x, y = a.get(k), b.get(k)
                if not _same(x, y):
                    changes.append({"field": f"{key}.{k}", "before": x, "after": y})
        else:
            changes.append({"field": key, "before": a, "after": b})
    return changes


def _diff_variants(before, after):
    changes = []
    old = {v["id"]: v for v in before}
    new = {v["id"]: v for v in after}
    for vid, v in new.items():
        prior = old.get(vid)
        if prior is None:
            changes.append({"field": f"variants[{vid}]", "before": None, "after": v})
            continue
        for k in v.keys():
            if not _same(prior.get(k), v.get(k)):
                changes.append(
                    {"field": f"variants[{vid}].{k}", "before": prior.get(k), "after": v.get(k)}
                )
    for vid, v in old.items():
        if vid not in new:
            changes.append({"field": f"variants[{vid}]", "before": v, "after": None})
    order_before = [v["id"] for v in before]
    order_after = [v["id"] for v in after]
    if not changes and order_before != order_after:
        changes.append({"field": "variants.order", "before": order_before, "after": order_after})
    return changes
