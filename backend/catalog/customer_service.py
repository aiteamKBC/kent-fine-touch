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

from .models import AuditEntry, CustomerServiceSettings
from .records import iso, record_audit


def display_phone(number):
    if number.country_code == 20:
        return phonenumbers.normalize_digits_only(
            phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.NATIONAL)
        )
    return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.INTERNATIONAL)


class SettingsSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=50)
    email = serializers.EmailField(max_length=254)

    class Meta:
        model = CustomerServiceSettings
        fields = ("phone", "email")

    def validate_phone(self, value):
        compact = re.sub(r"[\s().-]", "", value)
        if re.fullmatch(r"\+?\d{2,17}", compact):
            digits = phonenumbers.normalize_digits_only(compact)
            if compact.startswith("+"):
                digits = "+" + digits
            try:
                number = phonenumbers.parse(digits, "EG")
            except phonenumbers.NumberParseException:
                pass
            else:
                if phonenumbers.is_valid_number(number):
                    return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
        raise serializers.ValidationError("Enter a valid phone number.")


def current_settings():
    return CustomerServiceSettings.objects.filter(pk=1).first() or CustomerServiceSettings()


@api_view(["GET"])
@permission_classes([AllowAny])
def storefront_contact(request):
    config = current_settings()
    number = phonenumbers.parse(config.phone)
    return Response({
        "phone": display_phone(number),
        "phoneHref": f"tel:{config.phone}",
        "email": config.email,
        "emailHref": f"mailto:{quote(config.email, safe='@')}",
    })


@api_view(["GET", "PUT"])
@permission_classes([require("design:write")])
def settings(request):
    if request.method == "GET":
        return Response(SettingsSerializer(current_settings()).data)

    incoming = SettingsSerializer(data=request.data)
    incoming.is_valid(raise_exception=True)
    with transaction.atomic():
        config, _ = CustomerServiceSettings.objects.select_for_update().get_or_create(pk=1)
        before = SettingsSerializer(config).data
        config = incoming.update(config, incoming.validated_data)
        after = SettingsSerializer(config).data
        if before != after:
            record_audit(AuditEntry.Entity.STOREFRONT, "customer-service", {
                "version": 1,
                "actor": request.user.actor,
                "role": request.user.role,
                "timestamp": iso(timezone.now()),
                "action": "update",
                "before": before,
                "after": after,
            })
    return Response(after)
