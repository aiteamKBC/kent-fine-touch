"""Where the site's files are kept: on disk (development and tests), or in
Supabase Storage on the live site (KENT_MEDIA_STORAGE=supabase).

Objects are addressed by a flat name such as ``<sha256>.webp``. Names are made
by the server and checked against a pattern on every call, which also blocks
path traversal.

| Area     | Supabase bucket and folder  | Public | On disk (KENT_DATA_DIR)  |
|----------|-----------------------------|--------|--------------------------|
| uploads  | product-images/uploads/     | yes    | uploads/ (or KENT_UPLOADS_DIR) |
| reviews  | review-images               | yes    | review-files/            |
| orders   | order-files                 | no     | order-files/             |
| videos   | product-images/videos/      | yes    | home-videos/             |
| imported | product-images/media/       | yes    | database/media/          |

The secret key never leaves the server. Public buckets are read by browsers
directly; the private order files are read by Django for staff only.
"""

import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from django.conf import settings

UPLOAD_NAME = re.compile(r"^[a-f0-9]{64}\.(jpg|png|webp)$")
REVIEW_NAME = re.compile(r"^[a-f0-9]{64}\.webp$")
VIDEO_NAME = re.compile(r"^[a-f0-9]{64}\.(mp4|webm)$")
IMPORTED_NAME = re.compile(r"^[a-f0-9]+\.(jpg|png|webp|gif|avif)$")

CONTENT_TYPES = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "gif": "image/gif",
    "avif": "image/avif",
    "mp4": "video/mp4",
    "webm": "video/webm",
}

AREAS = {
    "uploads": {"bucket": "product-images", "prefix": "uploads/", "public": True, "names": UPLOAD_NAME},
    "reviews": {"bucket": "review-images", "prefix": "", "public": True, "names": REVIEW_NAME},
    "orders": {"bucket": "order-files", "prefix": "", "public": False, "names": UPLOAD_NAME},
    "videos": {"bucket": "product-images", "prefix": "videos/", "public": True, "names": VIDEO_NAME},
}
# Product photos imported from Shopify, and their index (source URL ->
# /media/<file>) at media/index.json.
IMPORTED = {"bucket": "product-images", "prefix": "media/"}


def content_type(name):
    return CONTENT_TYPES[name.rsplit(".", 1)[1]]


class StorageError(Exception):
    pass


class LocalStorage:
    kind = "local"

    def __init__(self, root, names):
        self.root = Path(root)
        self.names = names

    def path(self, name):
        if not self.names.match(name):
            raise ValueError("Invalid file name")
        return self.root / name

    def put(self, name, data, content_type):
        target = self.path(name)
        self.root.mkdir(parents=True, exist_ok=True)
        temp = target.with_name(f"{target.name}.{os.getpid()}.{uuid.uuid4().hex}.tmp")
        temp.write_bytes(data)
        os.replace(temp, target)

    def put_file(self, name, source, content_type):
        """Moves a finished temporary file into place (large videos)."""
        target = self.path(name)
        self.root.mkdir(parents=True, exist_ok=True)
        os.replace(source, target)

    def get(self, name):
        try:
            return self.path(name).read_bytes()
        except FileNotFoundError:
            return None

    def remove(self, name):
        try:
            self.path(name).unlink()
        except FileNotFoundError:
            pass

    def exists(self, name):
        return self.path(name).is_file()

    def size(self, name):
        try:
            return self.path(name).stat().st_size
        except FileNotFoundError:
            return None

    def list(self):
        """Stored objects with their modification time (for orphan clean-up)."""
        try:
            entries = list(self.root.iterdir())
        except FileNotFoundError:
            return []
        result = []
        for entry in entries:
            if self.names.match(entry.name):
                try:
                    result.append({"name": entry.name, "modified": entry.stat().st_mtime})
                except FileNotFoundError:
                    pass  # removed meanwhile
        return result

    def public_url(self, name):
        return None


class SupabaseStorage:
    """Supabase Storage over its REST API, with the project's secret key."""

    kind = "supabase"

    def __init__(self, config, bucket, prefix, public, names):
        self.api = f"{config['url']}/storage/v1"
        self.key = config["key"]
        self.bucket = bucket
        self.prefix = prefix
        self.public = public
        self.names = names

    def _object(self, name):
        if not self.names.match(name):
            raise ValueError("Invalid file name")
        return f"{self.bucket}/{self.prefix}{name}"

    def _request(self, method, url, data=None, headers=None, timeout=60):
        request = urllib.request.Request(url, data=data, method=method, headers={
            "apikey": self.key, "Authorization": f"Bearer {self.key}", **(headers or {}),
        })
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    @staticmethod
    def _missing(status, body):
        # Supabase answers a missing object with 400 and "not_found".
        return status == 404 or (status == 400 and re.search(rb"not_found|NoSuchKey|404", body or b""))

    def _upload(self, name, data, content_type, size=None):
        headers = {
            "Content-Type": content_type,
            # Names are content hashes: an object never changes.
            "Cache-Control": "max-age=31536000",
            "x-upsert": "true",
        }
        if size is not None:
            headers["Content-Length"] = str(size)
        status, body = self._request("POST", f"{self.api}/object/{self._object(name)}", data, headers, timeout=600)
        if not 200 <= status < 300:
            raise StorageError(f"Supabase upload failed ({status}): {body[:200]!r}")

    def put(self, name, data, content_type):
        self._upload(name, data, content_type)

    def put_file(self, name, source, content_type):
        """Streams a file from disk (large videos), then removes it."""
        size = os.path.getsize(source)
        with open(source, "rb") as handle:
            self._upload(name, handle, content_type, size)
        os.unlink(source)

    def get(self, name):
        status, body = self._request("GET", f"{self.api}/object/{self._object(name)}")
        if 200 <= status < 300:
            return body
        if self._missing(status, body):
            return None
        raise StorageError(f"Supabase read failed ({status})")

    def remove(self, name):
        body = json.dumps({"prefixes": [self._object(name).split("/", 1)[1]]}).encode()
        status, reply = self._request(
            "DELETE", f"{self.api}/object/{self.bucket}", body, {"Content-Type": "application/json"},
        )
        if not 200 <= status < 300 and not self._missing(status, reply):
            raise StorageError(f"Supabase delete failed ({status})")

    def exists(self, name):
        status, body = self._request("HEAD", f"{self.api}/object/{self._object(name)}")
        if 200 <= status < 300:
            return True
        if status in (400, 404):
            return False
        raise StorageError(f"Supabase check failed ({status})")

    def size(self, name):
        return None  # served by Supabase directly

    def list(self):
        result = []
        offset = 0
        while True:
            body = json.dumps({"prefix": self.prefix.rstrip("/"), "limit": 1000, "offset": offset}).encode()
            status, reply = self._request(
                "POST", f"{self.api}/object/list/{self.bucket}", body, {"Content-Type": "application/json"},
            )
            if not 200 <= status < 300:
                raise StorageError(f"Supabase list failed ({status})")
            page = json.loads(reply)
            for item in page:
                if item.get("id") and self.names.match(item.get("name", "")):
                    stamp = item.get("updated_at") or item.get("created_at") or ""
                    result.append({"name": item["name"], "modified": _timestamp(stamp)})
            if len(page) < 1000:
                return result
            offset += 1000

    def public_url(self, name):
        return f"{self.api}/object/public/{self._object(name)}" if self.public else None


def _timestamp(value):
    from datetime import datetime

    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return 0


def _local_root(area):
    data = settings.KENT_DATA_DIR
    return {
        "uploads": settings.KENT_UPLOADS_DIR,
        "reviews": data / "review-files",
        "orders": data / "order-files",
        "videos": data / "home-videos",
    }[area]


_instances = {}


def storage_for(area):
    """The storage of one area (cached; settings are fixed per process)."""
    key = (area, id(settings.KENT_SUPABASE), str(settings.KENT_DATA_DIR), str(settings.KENT_UPLOADS_DIR))
    if key not in _instances:
        where = AREAS[area]
        config = settings.KENT_SUPABASE
        _instances[key] = (
            SupabaseStorage(config, where["bucket"], where["prefix"], where["public"], where["names"])
            if config
            else LocalStorage(_local_root(area), where["names"])
        )
    return _instances[key]


def imported_public_url(name):
    config = settings.KENT_SUPABASE
    if not config or not IMPORTED_NAME.match(name):
        return None
    return f"{config['url']}/storage/v1/object/public/{IMPORTED['bucket']}/{IMPORTED['prefix']}{name}"


def delivery_url(url):
    """Address browsers load an imported or uploaded product image from: the
    Supabase copy on the live site, the site's own path otherwise. Any other
    address (a Shopify CDN link, for example) is returned unchanged."""
    if not settings.KENT_SUPABASE:
        return url
    imported = re.match(r"^/media/([a-f0-9]+\.(?:jpg|png|webp|gif|avif))$", url)
    if imported:
        return imported_public_url(imported[1])
    uploaded = re.match(r"^/uploads/([a-f0-9]{64}\.(?:jpg|png|webp))$", url)
    if uploaded:
        return storage_for("uploads").public_url(uploaded[1]) or url
    return url


# ---------- The index of imported photos ----------
_index_cache = {"at": 0.0, "value": {}, "stamp": None}
INDEX_TTL = 10 * 60


def media_index():
    """Shopify source URL -> /media/<file>. Locally database/local/media.json
    (re-read when it changes); on the live site Supabase media/index.json,
    refreshed every ten minutes. If it cannot be read, the last good copy is
    kept (or none: images then load from their source URL)."""
    config = settings.KENT_SUPABASE
    if not config:
        path = settings.KENT_DATA_DIR / "media.json"
        try:
            stat = path.stat()
        except FileNotFoundError:
            return {}
        stamp = (str(path), stat.st_mtime_ns, stat.st_size)
        if _index_cache["stamp"] != stamp:
            try:
                _index_cache.update(value=json.loads(path.read_text(encoding="utf-8")), stamp=stamp)
            except (OSError, ValueError):
                return _index_cache["value"]
        return _index_cache["value"]
    now = time.monotonic()
    if _index_cache["stamp"] == "supabase" and now - _index_cache["at"] < INDEX_TTL:
        return _index_cache["value"]
    url = f"{config['url']}/storage/v1/object/{IMPORTED['bucket']}/{IMPORTED['prefix']}index.json"
    request = urllib.request.Request(url, headers={"apikey": config["key"], "Authorization": f"Bearer {config['key']}"})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            value = json.loads(response.read())
        if isinstance(value, dict):
            _index_cache.update(value=value, at=now, stamp="supabase")
    except (OSError, ValueError):
        import logging

        logging.getLogger(__name__).exception("Could not read the media index from Supabase")
    return _index_cache["value"]
