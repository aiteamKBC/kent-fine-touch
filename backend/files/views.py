"""File addresses served by Django, and the product photo upload.

On the live site (Supabase), public files redirect to their Supabase address
and the browser loads them from there; private order files are read here and
shown to staff only.
"""

import re

from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse, HttpResponseRedirect
from django.views.decorators.http import require_GET
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from django.conf import settings

from kent.permissions import require

from .images import MAX_UPLOAD_BYTES, ImageFileError, store_upload
from .storage import (
    CONTENT_TYPES, IMPORTED_NAME, REVIEW_NAME, UPLOAD_NAME, VIDEO_NAME, content_type, imported_public_url, storage_for,
)

YEAR = "public, max-age=31536000, immutable"
SANDBOX = "default-src 'none'; sandbox"
VIDEO_CHUNK = 2 * 1024 * 1024

UPLOAD_ERRORS = {
    "size": ("The image must be 10 MB or less / يجب ألا يتجاوز حجم الصورة 10 ميجابايت", 413),
    "type": ("Only JPG, PNG, WebP and HEIC images are accepted / الصيغ المقبولة: JPG وPNG وWebP وHEIC", 415),
    "corrupt": ("The image could not be read / تعذرت قراءة الصورة", 415),
    "dimensions": ("Image dimensions are too large / أبعاد الصورة كبيرة جدًا", 413),
}


def _redirect(url, cache):
    response = HttpResponseRedirect(url)
    response["Cache-Control"] = cache
    return response


def _bytes(data, name, cache, extra=None):
    response = HttpResponse(data, content_type=content_type(name))
    response["Cache-Control"] = cache
    response["X-Content-Type-Options"] = "nosniff"
    for key, value in (extra or {}).items():
        response[key] = value
    return response


def _staff_can(request, permission):
    """Staff permission from the browser session (these are plain Django
    views, so the DRF principal is built here)."""
    from kent.auth import BrowserAuthentication

    try:
        principal, _ = BrowserAuthentication().authenticate(request)
    except Exception:
        return False
    return permission in (principal.staff_permissions or ())


# ---------- Product photos uploaded by staff ----------
@api_view(["POST"])
@permission_classes([require("products:write")])
@parser_classes([MultiPartParser])
def upload(request):
    """Multipart field "file". Returns the stored copy's /uploads/ address."""
    declared = int(request.META.get("CONTENT_LENGTH") or 0)
    if declared > MAX_UPLOAD_BYTES + 64 * 1024:
        message, status = UPLOAD_ERRORS["size"]
        return Response({"error": message, "code": "size"}, status=status)
    file = request.FILES.get("file")
    if file is None:
        return Response({"error": "Choose an image / اختر صورة", "code": "type"}, status=400)
    if file.size > MAX_UPLOAD_BYTES:
        message, status = UPLOAD_ERRORS["size"]
        return Response({"error": message, "code": "size"}, status=status)
    try:
        stored = store_upload(file.read())
    except ImageFileError as e:
        message, status = UPLOAD_ERRORS[e.code]
        return Response({"error": message, "code": e.code}, status=status)
    return Response(stored, status=200 if stored["deduplicated"] else 201)


def upload_is_public(url):
    """True when a visible (Active, not deleted) product uses this upload."""
    from catalog.models import Product

    return Product.objects.filter(
        Q(images__url=url) | Q(variants__image=url),
        status=Product.Status.ACTIVE, deleted_at__isnull=True,
    ).exists()


@require_GET
def uploaded(request, name):
    """Public when a visible product uses it; otherwise staff only (a photo
    of a Hidden product, or one not saved yet)."""
    if not UPLOAD_NAME.match(name):
        raise Http404
    public = upload_is_public(f"/uploads/{name}")
    if not public and not _staff_can(request, "products:read"):
        raise Http404
    cache = YEAR if public else "private, no-store"
    storage = storage_for("uploads")
    if direct := storage.public_url(name):
        return _redirect(direct, "public, max-age=86400" if public else "private, no-store")
    data = storage.get(name)
    if data is None:
        raise Http404
    return _bytes(data, name, cache, {"Content-Security-Policy": SANDBOX})


# ---------- Customer order files (private) ----------
@require_GET
def order_file(request, name):
    if not UPLOAD_NAME.match(name) or not _staff_can(request, "orders:read"):
        raise Http404
    data = storage_for("orders").get(name)
    if data is None:
        raise Http404
    return _bytes(data, name, "private, no-store", {"Content-Security-Policy": SANDBOX})


# ---------- Review screenshots ----------
@require_GET
def review_image(request, name):
    if not REVIEW_NAME.match(name):
        raise Http404
    storage = storage_for("reviews")
    if direct := storage.public_url(name):
        return _redirect(direct, "public, max-age=86400")
    data = storage.get(name)
    if data is None:
        raise Http404
    return _bytes(data, name, YEAR)


# ---------- Product photos imported from Shopify ----------
@require_GET
def imported(request, name):
    if not IMPORTED_NAME.match(name):
        raise Http404
    if direct := imported_public_url(name):
        return _redirect(direct, "public, max-age=86400")
    path = settings.KENT_IMPORTED_MEDIA_DIR / name
    if not path.is_file():
        raise Http404
    response = FileResponse(open(path, "rb"), content_type=content_type(name))
    response["Cache-Control"] = YEAR
    return response


# ---------- The home page video (byte ranges, so players can seek) ----------
RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")


@require_GET
def home_video(request, name):
    match = VIDEO_NAME.match(name)
    if not match:
        raise Http404
    storage = storage_for("videos")
    if direct := storage.public_url(name):
        # Supabase serves byte ranges itself.
        return _redirect(direct, "public, max-age=86400")
    size = storage.size(name)
    if size is None:
        raise Http404
    headers = {
        "Content-Type": CONTENT_TYPES[match[1]],
        "Accept-Ranges": "bytes",
        "Cache-Control": YEAR,
        "X-Content-Type-Options": "nosniff",
    }
    wanted = RANGE.match(request.headers.get("Range", ""))
    if not wanted and size <= VIDEO_CHUNK:
        return _video(storage.path(name), 0, size - 1, size, headers, partial=False)
    start = int(wanted[1]) if wanted and wanted[1] else 0
    end = int(wanted[2]) if wanted and wanted[2] else start + VIDEO_CHUNK - 1
    if wanted and not wanted[1] and wanted[2]:
        start, end = max(0, size - int(wanted[2])), size - 1
    end = min(end, size - 1)
    if start >= size or start > end:
        response = HttpResponse(status=416)
        response["Content-Range"] = f"bytes */{size}"
        return response
    return _video(storage.path(name), start, end, size, headers, partial=True)


def _video(path, start, end, size, headers, partial):
    with open(path, "rb") as handle:
        handle.seek(start)
        data = handle.read(end - start + 1)
    response = HttpResponse(data, status=206 if partial else 200)
    for key, value in headers.items():
        response[key] = value
    response["Content-Length"] = str(len(data))
    if partial:
        response["Content-Range"] = f"bytes {start}-{end}/{size}"
    return response
