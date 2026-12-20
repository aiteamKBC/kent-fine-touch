"""Checking and storing uploaded images.

The browser-declared type and the file name are never trusted. The format is
read from the first bytes, the image is fully decoded (refusing truncated or
disguised files), then re-encoded. Re-encoding applies the EXIF orientation
and drops all metadata, such as camera details and GPS location. Files are
named by the SHA-256 of the clean bytes, so the same image is stored once.
"""

import base64
import hashlib
import io
import re

from PIL import Image, ImageOps

from .storage import CONTENT_TYPES, storage_for

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_REVIEW_BYTES = 5 * 1024 * 1024
MAX_LOGO_BYTES = 1024 * 1024

HEIC_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1"}


def sniff(data):
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def is_heic(data):
    """iPhone photos (HEIC/HEIF). AVIF is not included."""
    return len(data) >= 12 and data[4:8] == b"ftyp" and data[8:12] in HEIC_BRANDS


class ImageFileError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code  # size | type | corrupt | dimensions


def _open(data, max_pixels, heic=False):
    """Fully decoded image, rotated upright. Refuses images over max_pixels
    (checked from the header, before decoding)."""
    if heic:
        import pillow_heif

        pillow_heif.register_heif_opener()
    try:
        image = Image.open(io.BytesIO(data))
        if image.width * image.height > max_pixels:
            raise ImageFileError("dimensions")
        image.load()
        image = ImageOps.exif_transpose(image)
    except ImageFileError:
        raise
    except Image.DecompressionBombError:
        raise ImageFileError("dimensions")
    except Exception:
        raise ImageFileError("corrupt")
    if image.width < 1 or image.height < 1:
        raise ImageFileError("corrupt")
    return image


def _fit(image, width, height):
    """Scaled down to fit inside width x height (never enlarged)."""
    if image.width > width or image.height > height:
        image = image.copy()
        image.thumbnail((width, height), Image.LANCZOS)
    return image


def _encode(image, fmt, quality=90):
    out = io.BytesIO()
    if fmt == "jpg":
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        image.save(out, "JPEG", quality=quality, optimize=True, progressive=True)
    elif fmt == "png":
        image.save(out, "PNG", optimize=True, compress_level=9)
    else:
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        image.save(out, "WEBP", quality=quality, method=6)
    return out.getvalue()


def _store(area, data, fmt):
    name = f"{hashlib.sha256(data).hexdigest()}.{fmt}"
    storage = storage_for(area)
    existed = storage.exists(name)
    if not existed:
        storage.put(name, data, CONTENT_TYPES[fmt])
    return name, existed


def store_upload(data):
    """A product photo from the admin: JPG, PNG, WebP or HEIC, at most 10 MB.
    HEIC is stored as JPG (browsers other than Safari cannot show it); very
    large photos are scaled down to 4096 px on the longest side."""
    if not data or len(data) > MAX_UPLOAD_BYTES:
        raise ImageFileError("size")
    heic = is_heic(data)
    fmt = "jpg" if heic else sniff(data)
    if not fmt:
        raise ImageFileError("type")
    image = _fit(_open(data, 40_000_000, heic), 4096, 4096)
    clean = _encode(image, fmt, 90)
    name, existed = _store("uploads", clean, fmt)
    return {
        "url": f"/uploads/{name}",
        "width": image.width,
        "height": image.height,
        "bytes": len(clean),
        "deduplicated": existed,
    }


def store_review_image(data):
    """A screenshot of a customer review: stored as WebP, fit 1400 x 2400."""
    if not data or len(data) > MAX_REVIEW_BYTES:
        raise ImageFileError("size")
    if not sniff(data):
        raise ImageFileError("type")
    image = _fit(_open(data, 40_000_000), 1400, 2400)
    name, _ = _store("reviews", _encode(image, "webp", 88), "webp")
    return name


LOGO_DATA_URL = re.compile(r"^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$")


def store_logo(data_url):
    """A customer's logo for a personalised order, sent as a data URL. Kept
    in the private order files; returns its /order-files/ address."""
    return store_logo_noting_new(data_url)[0]


def store_logo_noting_new(data_url):
    """store_logo, also saying whether the file is new (not stored before)."""
    match = LOGO_DATA_URL.match(data_url or "")
    if not match:
        raise ImageFileError("type")
    try:
        data = base64.b64decode(match[2], validate=True)
    except ValueError:
        raise ImageFileError("type")
    if not data or len(data) > MAX_LOGO_BYTES:
        raise ImageFileError("size")
    fmt = sniff(data)
    if not fmt:
        raise ImageFileError("type")
    image = _fit(_open(data, 25_000_000), 2048, 2048)
    name, existed = _store("orders", _encode(image, fmt, 92), fmt)
    return f"/order-files/{name}", not existed
