"""Customer reviews: screenshots of genuine customer opinions.

Staff upload the image through the frontend (which validates, re-encodes and
stores the file), then register it here with optional customer and product
names. The storefront only receives visible reviews, and none while the
section is switched off.
"""

import re

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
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
    if not current_settings().enabled:
        return Response({"reviews": []})
    reviews = CustomerReview.objects.filter(visible=True)
    return Response({
        "reviews": [
            {
                "id": review.id,
                "image": f"/review-images/{review.image}",
                "customerName": review.customer_name,
                "productName": review.product_name,
            }
            for review in reviews
        ]
    })


@api_view(["GET", "POST"])
@permission_classes([require("design:write")])
def reviews(request):
    if request.method == "GET":
        return Response(staff_payload())
    incoming = ReviewSerializer(data=request.data)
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
