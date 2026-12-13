"""Contact us messages: sent from the storefront form, read by staff.

Anyone may send one (with a few limits against floods); only staff who can
see customers read, mark or delete them.
"""

import re
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import ContactMessage

PHONE = re.compile(r"^\+?[0-9 ]{8,16}$")
LIMITS = {"name": 80, "email": 120, "phone": 20, "country": 40, "message": 1500}
# The same sender at most 3 times in 10 minutes; the whole form 60 an hour.
PER_SENDER = (3, timedelta(minutes=10))
PER_HOUR = 60


def as_json(item):
    return {
        "id": item.id,
        "name": item.name,
        "email": item.email,
        "phone": item.phone,
        "country": item.country,
        "message": item.message,
        "read": item.read,
        "createdAt": item.created_at.isoformat(),
    }


def staff_payload():
    items = ContactMessage.objects.all()[:500]
    return {
        "messages": [as_json(item) for item in items],
        "unread": ContactMessage.objects.filter(read=False).count(),
    }


@api_view(["POST"])
@permission_classes([AllowAny])
def send(request):
    data = request.data if isinstance(request.data, dict) else {}
    # A hidden field people never fill in: bots that do are quietly ignored.
    if str(data.get("website") or "").strip():
        return Response({"sent": True}, status=201)
    values = {key: str(data.get(key) or "").strip() for key in LIMITS}
    fields = {}
    for key, limit in LIMITS.items():
        if not values[key]:
            fields[key] = "required"
        elif len(values[key]) > limit:
            fields[key] = "invalid"
    if "email" not in fields:
        try:
            validate_email(values["email"])
        except ValidationError:
            fields["email"] = "invalid"
    if "phone" not in fields and not PHONE.fullmatch(values["phone"]):
        fields["phone"] = "invalid"
    if fields:
        return Response({"error": "invalid", "fields": fields}, status=400)
    now = timezone.now()
    count, window = PER_SENDER
    recent = ContactMessage.objects.filter(created_at__gte=now - window)
    same_sender = recent.filter(email__iexact=values["email"]) | recent.filter(
        phone=values["phone"]
    )
    if (
        same_sender.count() >= count
        or ContactMessage.objects.filter(
            created_at__gte=now - timedelta(hours=1)
        ).count()
        >= PER_HOUR
    ):
        return Response({"error": "too_many"}, status=429)
    ContactMessage.objects.create(**values)
    return Response({"sent": True}, status=201)


@api_view(["GET"])
@permission_classes([require("customers:read")])
def staff_list(request):
    return Response(staff_payload())


@api_view(["PUT", "DELETE"])
@permission_classes([require("customers:read")])
def staff_message(request, pk):
    with transaction.atomic():
        item = ContactMessage.objects.select_for_update().filter(pk=pk).first()
        if not item:
            return Response({"error": "Not found"}, status=404)
        if request.method == "DELETE":
            item.delete()
            return Response(staff_payload())
        read = request.data.get("read") if isinstance(request.data, dict) else None
        if not isinstance(read, bool):
            return Response({"error": "Invalid"}, status=400)
        if item.read != read:
            item.read = read
            item.save(update_fields=["read"])
    return Response(staff_payload())
