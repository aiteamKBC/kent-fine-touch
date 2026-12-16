"""Catalog logic shared by the admin's product and collection screens:
saving a product record and saving a collection's order. Staff
writes require the staff role's permission. Records use the shared product
record (catalog/records.py).
"""

import re

from django.db import transaction
from django.db.models import Prefetch
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import Category, CollectionOrder, Product, ProductImage, Variant
from .records import diff_records, record_audit, save_record, to_record

UPLOAD = re.compile(r"^/uploads/[a-f0-9]{64}\.(jpg|png|webp)$")
MEDIA = re.compile(r"^/media/[a-f0-9]+\.(jpg|png|webp|gif|avif)$")
HANDLE = re.compile(r"^[\w-]+$", re.UNICODE)
DISPLAY_ONLY = {"source", "previews", "origin", "officeSetFields", "discardedUploads"}


def products_queryset():
    return Product.objects.prefetch_related(
        Prefetch("variants", queryset=Variant.objects.order_by("position")),
        Prefetch("images", queryset=ProductImage.objects.order_by("position", "id")),
    )


# ---------- Validation of a whole product record ----------
class Bilingual(serializers.Serializer):
    ar = serializers.CharField(allow_blank=True, max_length=60000, trim_whitespace=False)
    en = serializers.CharField(allow_blank=True, max_length=60000, trim_whitespace=False)


class ImageInput(serializers.Serializer):
    url = serializers.CharField(max_length=2000)
    alt = serializers.CharField(allow_blank=True, max_length=400, trim_whitespace=False)
    position = serializers.IntegerField(min_value=0)
    kind = serializers.ChoiceField(choices=["product", "dimensions"], required=False)

    def validate_url(self, value):
        if value.startswith("https://") or MEDIA.match(value) or UPLOAD.match(value):
            return value
        raise serializers.ValidationError("Unsupported image URL")


class OptionInput(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    value = serializers.CharField(max_length=300)


class VariantInput(serializers.Serializer):
    id = serializers.CharField(max_length=100)
    sku = serializers.CharField(allow_blank=True, max_length=100)
    options = OptionInput(many=True, max_length=3)
    price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    inventory = serializers.IntegerField()
    tracker = serializers.CharField(allow_blank=True, max_length=100)
    policy = serializers.ChoiceField(choices=["deny", "continue"])
    image = serializers.CharField(allow_blank=True, max_length=2000)
    incomplete = serializers.BooleanField()


class CustomizationInput(serializers.Serializer):
    enabled = serializers.BooleanField()
    name = serializers.BooleanField()
    text = serializers.BooleanField()
    logo = serializers.BooleanField()
    instructions = serializers.BooleanField()
    limit = serializers.IntegerField(min_value=1, max_value=500)
    charge = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, max_value=100000)
    preparation = Bilingual()


class ProductInput(serializers.Serializer):
    id = serializers.CharField(max_length=100)
    handle = serializers.CharField(max_length=300)
    title = Bilingual()
    description = Bilingual()
    status = serializers.ChoiceField(choices=Product.Status.choices)
    category = serializers.ChoiceField(choices=Category.choices)
    type = serializers.CharField(allow_blank=True, max_length=200)
    images = ImageInput(many=True, max_length=100)
    variants = VariantInput(many=True, min_length=1, max_length=200)
    attributes = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=3000))
    tags = serializers.ListField(child=serializers.CharField(max_length=300), max_length=500)
    translation = serializers.ChoiceField(choices=Product.Translation.choices)
    deletedAt = serializers.DateTimeField(allow_null=True)
    customization = CustomizationInput()

    def validate_handle(self, value):
        if not HANDLE.match(value):
            raise serializers.ValidationError("Invalid handle")
        return value

    def validate(self, data):
        if not data["title"]["ar"].strip():
            raise serializers.ValidationError({"title": "Arabic title is required"})
        ids = [v["id"] for v in data["variants"]]
        if len(set(ids)) != len(ids):
            raise serializers.ValidationError({"variants": "Duplicate variant IDs"})
        urls = [i["url"] for i in data["images"]]
        if len(set(urls)) != len(urls):
            raise serializers.ValidationError({"images": "Duplicate images"})
        return data


def error(message, code, http, **extra):
    return Response({"error": message, "code": code, **extra}, status=http)


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"ok": True, "time": timezone.now().isoformat()})


@transaction.atomic
def save_product(request, product_id, payload=None):
    """Saves a whole product record: {action, product}. Also used by the
    admin save (catalog/staff_catalog.py), which prepares the record."""
    role = getattr(request.user, "role", None)
    if not require("products:write")().has_permission(request, None):
        return error("Unauthorized / غير مصرح", "forbidden", 403)
    data = request.data if payload is None else payload
    action = data.get("action")
    record = data.get("product")
    if action not in ("create", "update", "delete") or not isinstance(record, dict):
        return error("Invalid request / طلب غير صالح", "invalid", 400)
    if record.get("id") != product_id:
        return error("Product ID mismatch / تعارض في معرّف المنتج", "invalid", 400)
    # Provenance is server-owned; display-only staff fields are never stored.
    record = {k: v for k, v in record.items() if k not in DISPLAY_ONLY}
    existing = products_queryset().select_for_update().filter(pk=product_id).first()
    if action == "create" and existing:
        return error("Product already exists / المنتج موجود بالفعل", "conflict", 409)
    if action != "create" and not existing:
        return error("Product not found / المنتج غير موجود", "not_found", 404)
    if existing and existing.deleted_at:
        return error(
            "Product was deleted and cannot be modified / المنتج محذوف ولا يمكن تعديله",
            "deleted",
            409,
        )
    if action == "delete":
        # Soft delete: the stored record is kept as it is, with deletedAt.
        record = {
            **to_record(existing, source="none"),
            "deletedAt": timezone.now().isoformat().replace("+00:00", "Z"),
        }
    parsed = ProductInput(data=record)
    if action != "delete" and not parsed.is_valid():
        return error("Invalid product / بيانات منتج غير صالحة", "invalid", 400, fields=parsed.errors)
    if Product.objects.filter(handle=record["handle"]).exclude(pk=product_id).exists():
        return error("Handle already exists / رابط المنتج مستخدم بالفعل", "conflict", 409)

    variant_ids = [v["id"] for v in record.get("variants", [])]
    if Variant.objects.filter(id__in=variant_ids).exclude(product_id=product_id).exists():
        return error(
            "A variant ID belongs to another product / معرّف متغير مستخدم في منتج آخر",
            "conflict",
            409,
        )
    before = to_record(existing, source="none") if existing else None
    save_record(record, edited=True)
    after = to_record(products_queryset().get(pk=product_id), source="none")
    changes = diff_records(before, after)
    if action == "update" and not changes:
        return Response({"ok": True, "changes": 0})
    entry = {
        "version": 2,
        "actor": request.user.actor,
        "role": role,
        "timestamp": timezone.now().isoformat().replace("+00:00", "Z"),
        "productId": product_id,
        "action": action,
        "changes": changes,
    }
    record_audit("product", product_id, entry)
    return Response({"ok": True, "changes": len(changes)})


class CollectionInput(serializers.Serializer):
    ids = serializers.ListField(child=serializers.CharField(max_length=200), max_length=5000)
    expected = serializers.CharField(allow_null=True)


@api_view(["PUT"])
@permission_classes([require("products:write")])
@transaction.atomic
def collection_detail(request, key):
    """Saves a collection's order: {ids, expected}, where expected is the
    updatedAt the screen loaded (someone else saving meanwhile is a conflict)."""
    if key not in Category.values or key == Category.REVIEW:
        return error("Unknown collection / مجموعة غير معروفة", "not_found", 404)
    parsed = CollectionInput(data=request.data)
    if not parsed.is_valid():
        return error("Invalid request / طلب غير صالح", "invalid", 400, fields=parsed.errors)
    ids = parsed.validated_data["ids"]
    if len(set(ids)) != len(ids):
        return error("Duplicate products / منتجات مكررة", "invalid", 400)
    members = set(
        Product.objects.filter(category=key, deleted_at__isnull=True).values_list("id", flat=True)
    )
    if set(ids) != members:
        return error(
            "The collection changed. Reload and try again. / تغيّرت المجموعة. أعد التحميل وحاول مرة أخرى.",
            "conflict",
            409,
        )
    current = CollectionOrder.objects.select_for_update().filter(key=key).first()
    stamp = current.updated_at.isoformat().replace("+00:00", "Z") if current else None
    if stamp != parsed.validated_data["expected"]:
        return error(
            "Someone saved this order meanwhile. Reload. / حفظ شخص آخر الترتيب. أعد التحميل.",
            "conflict",
            409,
        )
    now = timezone.now()
    role = request.user.role
    before = current.product_ids if current else None
    CollectionOrder.objects.update_or_create(
        key=key, defaults={"product_ids": ids, "updated_at": now, "updated_by": role}
    )
    timestamp = now.isoformat().replace("+00:00", "Z")
    record_audit(
        "collection",
        key,
        {
            "version": 1,
            "actor": request.user.actor,
            "role": role,
            "timestamp": timestamp,
            "collection": key,
            "action": "reorder",
            "before": before,
            "after": ids,
        },
    )
    return Response({"ok": True, "updatedAt": timestamp})

