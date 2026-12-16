"""Customer reviews: screenshots of genuine customer opinions.

Staff upload the screenshot here (multipart: image, customerName,
productName); files/images.py checks, re-encodes and stores it. The
storefront only receives visible reviews, and none while the section is
switched off.
"""

import re

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import AuditEntry, CustomerReview, ReviewSettings
from .records import iso, record_audit

IMAGE_NAME = re.compile(r"^[a-f0-9]{64}\.webp$")


class ReviewSerializer(serializers.ModelSerializer):
    customerName = serializers.CharField(
        source="customer_name", max_length=100, allow_blank=True, required=False
    )
    productName = serializers.CharField(
        source="product_name", max_length=150, allow_blank=True, required=False
    )

    class Meta:
        model = CustomerReview
        fields = ("id", "image", "customerName", "productName", "visible", "position")
        read_only_fields = ("id", "position")

    def validate_image(self, value):
        if not IMAGE_NAME.fullmatch(value):
            raise serializers.ValidationError("Invalid image.")
        return value

    def validate_customerName(self, value):
        return value.strip()

    def validate_productName(self, value):
        return value.strip()


def current_settings():
    return ReviewSettings.objects.filter(pk=1).first() or ReviewSettings()


def audit(request, entity_id, action, before, after):
    record_audit(AuditEntry.Entity.STOREFRONT, entity_id, {
        "version": 1,
        "actor": request.user.actor,
        "role": request.user.role,
        "timestamp": iso(timezone.now()),
        "action": action,
        "before": before,
        "after": after,
    })


def staff_payload():
    return {
        "enabled": current_settings().enabled,
        "reviews": ReviewSerializer(CustomerReview.objects.all(), many=True).data,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def storefront_reviews(request):
    return Response({"reviews": storefront_payload()})


def storefront_payload():
    if not current_settings().enabled:
        return []
    return [
        {
            "id": review.id,
            "image": f"/review-images/{review.image}",
            "customerName": review.customer_name,
            "productName": review.product_name,
        }
        for review in CustomerReview.objects.filter(visible=True)
    ]


REVIEW_FILE_ERRORS = {
    "size": ("The image must be 5 MB or less / يجب ألا يتجاوز حجم الصورة 5 ميجابايت", 413),
    "type": ("Only JPG, PNG and WebP images are accepted / الصيغ المقبولة: JPG وPNG وWebP", 415),
    "corrupt": ("The image could not be read / تعذرت قراءة الصورة", 415),
    "dimensions": ("Image dimensions are too large / أبعاد الصورة كبيرة جدًا", 413),
}


@api_view(["GET", "POST"])
@permission_classes([require("design:write")])
@parser_classes([JSONParser, MultiPartParser])
def reviews(request):
    if request.method == "GET":
        return Response(staff_payload())
    from files.images import ImageFileError, store_review_image

    data = request.data
    upload = request.FILES.get("image")
    if upload is None:
        message, http = REVIEW_FILE_ERRORS["type"]
        return Response({"error": "type", "code": "missing", "message": message}, status=400)
    try:
        name = store_review_image(upload.read())
    except ImageFileError as e:
        message, http = REVIEW_FILE_ERRORS[e.code]
        # "error" is the short key the admin screen translates.
        key = "read" if e.code in ("corrupt", "dimensions") else e.code
        return Response({"error": key, "code": e.code, "message": message}, status=http)
    data = {
        "image": name,
        "customerName": str(data.get("customerName") or "")[:150],
        "productName": str(data.get("productName") or "")[:150],
    }
    incoming = ReviewSerializer(data=data)
    incoming.is_valid(raise_exception=True)
    with transaction.atomic():
        last = CustomerReview.objects.aggregate(top=Max("position"))["top"]
        review = incoming.save(position=(last or 0) + 1)
        after = ReviewSerializer(review).data
        audit(request, f"review:{review.id}", "create", None, after)
    return Response(staff_payload(), status=201)


@api_view(["PUT", "DELETE"])
@permission_classes([require("design:write")])
def review(request, pk):
    with transaction.atomic():
        item = CustomerReview.objects.select_for_update().filter(pk=pk).first()
        if not item:
            return Response({"error": "Not found"}, status=404)
        before = ReviewSerializer(item).data
        if request.method == "DELETE":
            image = item.image
            item.delete()
            audit(request, f"review:{pk}", "delete", before, None)
            in_use = CustomerReview.objects.filter(image=image).exists()
            if not in_use:
                transaction.on_commit(lambda: remove_review_image(image))
            return Response({**staff_payload(), "removedImage": None if in_use else image})
        incoming = ReviewSerializer(item, data=request.data, partial=True)
        incoming.is_valid(raise_exception=True)
        data = {k: v for k, v in incoming.validated_data.items() if k != "image"}
        for key, value in data.items():
            setattr(item, key, value)
        item.save()
        after = ReviewSerializer(item).data
        if before != after:
            audit(request, f"review:{pk}", "update", before, after)
    return Response(staff_payload())


def remove_review_image(name):
    from files.storage import storage_for

    if IMAGE_NAME.match(name or ""):
        storage_for("reviews").remove(name)


@api_view(["POST"])
@permission_classes([require("design:write")])
def move(request, pk):
    """Moves a review one place earlier or later in the storefront order."""
    direction = request.data.get("direction")
    if direction not in ("earlier", "later"):
        return Response({"error": "Invalid direction"}, status=400)
    with transaction.atomic():
        items = list(CustomerReview.objects.select_for_update())
        index = next((i for i, r in enumerate(items) if r.id == pk), None)
        if index is None:
            return Response({"error": "Not found"}, status=404)
        target = index - 1 if direction == "earlier" else index + 1
        if 0 <= target < len(items):
            items[index], items[target] = items[target], items[index]
            for position, item in enumerate(items, start=1):
                if item.position != position:
                    item.position = position
                    item.save(update_fields=["position"])
            audit(request, f"review:{pk}", "move", None, {"direction": direction})
    return Response(staff_payload())


@api_view(["PUT"])
@permission_classes([require("design:write")])
def settings(request):
    enabled = request.data.get("enabled")
    if not isinstance(enabled, bool):
        return Response({"error": "Invalid settings"}, status=400)
    with transaction.atomic():
        config, _ = ReviewSettings.objects.select_for_update().get_or_create(pk=1)
        if config.enabled != enabled:
            audit(request, "reviews", "update", {"enabled": config.enabled}, {"enabled": enabled})
            config.enabled = enabled
            config.save()
    return Response(staff_payload())
