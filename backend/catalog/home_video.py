"""The home page video section: one uploaded video staff can replace,
switch off or delete. The frontend validates and stores the file; this keeps
its name, an optional title and whether the section is shown."""

import re

from django.db import transaction
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent.permissions import require

from .models import AuditEntry, HomeVideo
from .records import iso, record_audit

VIDEO_NAME = re.compile(r"^[a-f0-9]{64}\.(mp4|webm)$")
TEXT_LIMITS = {"title": 120, "eyebrow": 60, "subtitle": 200}


def current():
    return HomeVideo.objects.filter(pk=1).first() or HomeVideo()


def payload(item):
    return {
        "video": item.video,
        "title": item.title,
        "eyebrow": item.eyebrow,
        "subtitle": item.subtitle,
        "enabled": item.enabled,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def storefront_video(request):
    item = current()
    if not (item.enabled and item.video):
        return Response({"video": None})
    return Response({"video": {
        "src": f"/home-videos/{item.video}",
        "title": item.title,
        "eyebrow": item.eyebrow,
        "subtitle": item.subtitle,
    }})


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([require("design:write")])
def settings(request):
    if request.method == "GET":
        return Response(payload(current()))
    with transaction.atomic():
        item, _ = HomeVideo.objects.select_for_update().get_or_create(pk=1)
        before = payload(item)
        previous = item.video
        if request.method == "DELETE":
            item.video = ""
            item.title = ""
            item.eyebrow = ""
            item.subtitle = ""
        else:
            data = request.data if isinstance(request.data, dict) else {}
            if "video" in data:
                name = data["video"]
                if not isinstance(name, str) or not VIDEO_NAME.fullmatch(name):
                    return Response({"error": "Invalid video"}, status=400)
                item.video = name
            for field, limit in TEXT_LIMITS.items():
                if field in data:
                    value = data[field]
                    if not isinstance(value, str) or len(value.strip()) > limit:
                        return Response({"error": "Invalid title"}, status=400)
                    setattr(item, field, value.strip())
            if "enabled" in data:
                if not isinstance(data["enabled"], bool):
                    return Response({"error": "Invalid settings"}, status=400)
                item.enabled = data["enabled"]
        item.save()
        after = payload(item)
        if before != after:
            record_audit(AuditEntry.Entity.STOREFRONT, "home-video", {
                "version": 1,
                "actor": request.user.actor,
                "role": request.user.role,
                "timestamp": iso(timezone.now()),
                "action": "delete" if request.method == "DELETE" else "update",
                "before": before,
                "after": after,
            })
    removed = previous if previous and previous != item.video else None
    return Response({**after, "removedVideo": removed})
