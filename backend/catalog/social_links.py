"""The store's Instagram and Facebook links (design:write to change)."""

from urllib.parse import urlsplit

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import AuditEntry, SocialLinks
from .records import iso, record_audit

# Each link must point at its own network, over HTTPS.
HOSTS = {
    "instagram": ("instagram.com",),
    "facebook": ("facebook.com", "fb.com"),
}


def clean_link(value, field):
    value = (value or "").strip()
    if not value:
        return ""
    if "://" not in value:
        value = "https://" + value
    parts = urlsplit(value)
    host = (parts.hostname or "").lower()
    if host.startswith("www.") or host.startswith("m."):
        host = host.split(".", 1)[1]
    if (
        parts.scheme not in ("http", "https")
        or host not in HOSTS[field]
        or not parts.path.strip("/")
    ):
        raise serializers.ValidationError("Enter a valid link.")
    return "https://" + (parts.hostname or "").lower() + parts.path.rstrip("/") + (
        "?" + parts.query if parts.query else ""
    )


class LinksSerializer(serializers.ModelSerializer):
    instagram = serializers.CharField(max_length=300, allow_blank=True)
    facebook = serializers.CharField(max_length=300, allow_blank=True)

    class Meta:
        model = SocialLinks
        fields = ("instagram", "facebook")

    def validate_instagram(self, value):
        return clean_link(value, "instagram")

    def validate_facebook(self, value):
        return clean_link(value, "facebook")


def current_links():
    return SocialLinks.objects.filter(pk=1).first() or SocialLinks()


@api_view(["GET"])
@permission_classes([AllowAny])
def storefront_links(request):
    return Response(LinksSerializer(current_links()).data)


@api_view(["GET", "PUT"])
@permission_classes([require("design:write")])
def settings(request):
    if request.method == "GET":
        return Response(LinksSerializer(current_links()).data)

    incoming = LinksSerializer(data=request.data)
    incoming.is_valid(raise_exception=True)
    with transaction.atomic():
        config, _ = SocialLinks.objects.select_for_update().get_or_create(pk=1)
        before = LinksSerializer(config).data
        config = incoming.update(config, incoming.validated_data)
        after = LinksSerializer(config).data
        if before != after:
            record_audit(AuditEntry.Entity.STOREFRONT, "social-links", {
                "version": 1,
                "actor": request.user.actor,
                "role": request.user.role,
                "timestamp": iso(timezone.now()),
                "action": "update",
                "before": before,
                "after": after,
            })
    return Response(after)
