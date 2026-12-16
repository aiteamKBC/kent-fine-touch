"""The home page video: uploaded by staff as the raw request body, checked by
its content (never re-encoded), and stored by the SHA-256 of its bytes.

The upload is streamed to a temporary file while hashing, so a large video is
never held in memory. H.265 (HEVC) MP4s are refused: many browsers cannot play
them (the admin explains how to convert them with HandBrake).
"""

import hashlib
import os
import uuid

from django.conf import settings

from .storage import CONTENT_TYPES, VIDEO_NAME, storage_for

MAX_VIDEO_BYTES = 100 * 1024 * 1024
CHUNK = 1024 * 1024


class VideoFileError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code  # size | type | codec


def sniff_video(head):
    """MP4 (ISO base media: an "ftyp" box at offset 4) or WebM (EBML)."""
    if len(head) >= 12 and head[4:8] == b"ftyp":
        return "mp4"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    return None


def is_hevc(path):
    """True when the MP4's "moov" box (wherever it is) holds an HEVC sample
    entry ("hvc1" or "hev1")."""
    size = os.path.getsize(path)
    with open(path, "rb") as handle:
        at = 0
        while at + 8 <= size:
            handle.seek(at)
            header = handle.read(16)
            if len(header) < 8:
                return False
            length = int.from_bytes(header[:4], "big")
            kind = header[4:8]
            skip = 8
            if length == 1:
                if len(header) < 16:
                    return False
                length = int.from_bytes(header[8:16], "big")
                skip = 16
            elif length == 0:
                length = size - at
            if length < skip:
                return False
            if kind == b"moov":
                handle.seek(at + skip)
                box = handle.read(min(length - skip, 64 * 1024 * 1024))
                return b"hvc1" in box or b"hev1" in box
            at += length
    return False


def temp_dir():
    folder = settings.KENT_DATA_DIR / "home-videos"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def store_video(stream, declared_length=None):
    """Reads the upload from `stream` (file-like). Returns the stored name."""
    if declared_length is not None and declared_length > MAX_VIDEO_BYTES:
        raise VideoFileError("size")
    temp = temp_dir() / f"upload-{os.getpid()}-{uuid.uuid4().hex}.tmp"
    digest = hashlib.sha256()
    size = 0
    head = b""
    kept = False
    try:
        with open(temp, "wb") as out:
            while True:
                chunk = stream.read(CHUNK)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_VIDEO_BYTES:
                    raise VideoFileError("size")
                if len(head) < 12:
                    head = (head + chunk)[:12]
                digest.update(chunk)
                out.write(chunk)
        if not size:
            raise VideoFileError("size")
        fmt = sniff_video(head)
        if not fmt:
            raise VideoFileError("type")
        if fmt == "mp4" and is_hevc(temp):
            raise VideoFileError("codec")
        name = f"{digest.hexdigest()}.{fmt}"
        storage = storage_for("videos")
        if not storage.exists(name):
            storage.put_file(name, str(temp), CONTENT_TYPES[fmt])
            kept = True
        return name
    finally:
        if not kept:
            try:
                temp.unlink()
            except FileNotFoundError:
                pass


def remove_video(name):
    if name and VIDEO_NAME.match(name):
        storage_for("videos").remove(name)
