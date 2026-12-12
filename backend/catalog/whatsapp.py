import re
from urllib.parse import quote

import phonenumbers
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import AuditEntry, WhatsAppSettings
from .records import iso, record_audit


def international_digits(value):
    compact = re.sub(r"[\s().-]", "", value)
    if not re.fullmatch(r"\+?\d{2,17}", compact):
        return ""
    digits = phonenumbers.normalize_digits_only(compact)
    if not compact.startswith("+"):
        digits = digits.removeprefix("00")
    if not re.fullmatch(r"[1-9][0-9]{1,14}", digits):
        return ""
    try:
        number = phonenumbers.parse("+" + digits, None)
    except phonenumbers.NumberParseException:
        return ""
    if not phonenumbers.is_valid_number(number):
        return ""
    return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)[1:]


class SettingsSerializer(serializers.ModelSerializer):
    enabled = serializers.BooleanField()
    phone = serializers.CharField(max_length=50, allow_blank=True)
    messageAr = serializers.CharField(source="message_ar", max_length=1000, allow_blank=True)
    messageEn = serializers.CharField(source="message_en", max_length=1000, allow_blank=True)

    class Meta:
        model = WhatsAppSettings
        fields = ("enabled", "phone", "messageAr", "messageEn")

    def validate_phone(self, value):
        if not value:
            return ""
        phone = international_digits(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid international phone number.")
        return phone


def current_settings():
    return WhatsAppSettings.objects.filter(pk=1).first() or WhatsAppSettings()


@api_view(["GET"])
@permission_classes([AllowAny])
def storefront_contact(request):
    config = current_settings()
    phone = international_digits(config.phone)
    if not phone:
        return Response({"enabled": False, "links": None})

    base = f"https://wa.me/{phone}"
    messages = {"ar": config.message_ar, "en": config.message_en}
    links = {
        locale: f"{base}?text={quote(message, safe='')}" if message else base
        for locale, message in messages.items()
    }
    return Response({"enabled": config.enabled, "links": links})


@api_view(["GET", "PUT"])
@permission_classes([require("design:write")])
def settings(request):
    if request.method == "GET":
        return Response(SettingsSerializer(current_settings()).data)

    incoming = SettingsSerializer(data=request.data)
    incoming.is_valid(raise_exception=True)
    with transaction.atomic():
        config, _ = WhatsAppSettings.objects.select_for_update().get_or_create(pk=1)
        before = SettingsSerializer(config).data
        config = incoming.update(config, incoming.validated_data)
        after = SettingsSerializer(config).data
        if before != after:
            record_audit(AuditEntry.Entity.STOREFRONT, "whatsapp", {
                "version": 1,
                "actor": request.user.actor,
                "role": request.user.role,
                "timestamp": iso(timezone.now()),
                "action": "update",
                "before": before,
                "after": after,
            })
    return Response(after)
