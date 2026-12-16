"""The home page video section: one uploaded video staff can replace,
switch off or delete. The upload (``POST home-video/upload``, the raw video as
the request body) is checked and stored by files/videos.py; this keeps its
name, an optional title and whether the section is shown. A replaced or
deleted video file is removed."""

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
    return Response({"video": storefront_payload()})


def storefront_payload():
    item = current()
    if not (item.enabled and item.video):
        return None
    return {
        "src": f"/home-videos/{item.video}",
        "title": item.title,
        "eyebrow": item.eyebrow,
        "subtitle": item.subtitle,
    }


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([require("design:write")])
def settings(request):
    if request.method == "GET":
        return Response(payload(current()))
    data = request.data if isinstance(request.data, dict) else {}
    return save(request, request.method == "DELETE", data)


@api_view(["POST"])
@permission_classes([require("design:write")])
def upload(request):
    """The raw video is the request body; its title comes URI-encoded in the
    X-Video-Title header. Stored, then shown on the home page."""
    from urllib.parse import unquote

    from files.videos import VideoFileError, store_video

    try:
        declared = int(request.META.get("CONTENT_LENGTH") or 0)
    except ValueError:
        declared = 0
    try:
        name = store_video(request.stream, declared)
    except VideoFileError as e:
        messages = {
            "size": ("The video must be 100 MB or less / يجب ألا يتجاوز حجم الفيديو 100 ميجابايت", 413),
            "type": ("Only MP4 and WebM videos are accepted / الصيغ المقبولة: MP4 وWebM", 415),
            "codec": ("This video uses H.265 (HEVC) / هذا الفيديو بترميز H.265 (HEVC)", 415),
        }
        message, http = messages[e.code]
        return Response({"error": e.code, "code": e.code, "message": message}, status=http)
    title = unquote(request.headers.get("X-Video-Title", ""))[:120]
    return save(request, False, {"video": name, "title": title, "enabled": True})


def save(request, delete, data):
    with transaction.atomic():
        item, _ = HomeVideo.objects.select_for_update().get_or_create(pk=1)
        before = payload(item)
        previous = item.video
        if delete:
            item.video = ""
            item.title = ""
            item.eyebrow = ""
            item.subtitle = ""
        else:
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
                "action": "delete" if delete else "update",
                "before": before,
                "after": after,
            })
    removed = previous if previous and previous != item.video else None
    if removed and not HomeVideo.objects.filter(video=removed).exists():
        from files.videos import remove_video

        remove_video(removed)
    return Response({**after, "removedVideo": removed})
