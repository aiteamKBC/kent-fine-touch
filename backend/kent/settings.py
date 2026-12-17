"""Kent Fine Touch backend settings.

Database: the Neon PostgreSQL database named by DATABASE_URL (in backend/.env).
Without it, a local SQLite file (database/local/kent.sqlite3, ignored by Git)
is used. `manage.py test` always uses a throwaway local SQLite database.

Secrets come from the environment, or from backend/.env (ignored
by Git; real environment variables win). Without them, development defaults
are generated in database/local/; they are never valid in production
(DEBUG=false refuses to start without explicit values).
"""

import os
import secrets
import sys
from pathlib import Path

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BASE_DIR.parent


def _load_env_file(path: Path, skip: frozenset[str] = frozenset()) -> None:
    """Read KEY=VALUE lines from backend/.env (ignored by Git).

    A variable already set in the real environment always wins, so a server's
    own settings and the isolated test servers are never overridden.
    """
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if value and key not in skip:  # empty means "not set": keep defaults
            os.environ.setdefault(key, value)


# `manage.py test` never uses the database named in .env (the live Neon
# database): its tests run on a throwaway local SQLite database instead.
# Setting DATABASE_URL in the real environment still overrides this. The live
# site address and Google keys are skipped too, so tests behave the same on a
# machine whose .env holds them (each test sets them when it needs them).
_RUNNING_TESTS = len(sys.argv) > 1 and sys.argv[1] == "test"
_TEST_SKIPS = frozenset({"DATABASE_URL", "KENT_SITE_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"})
_load_env_file(
    BASE_DIR / ".env",
    skip=_TEST_SKIPS if _RUNNING_TESTS else frozenset(),
)

DEBUG = os.environ.get("KENT_DEBUG", "true").lower() == "true"

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY and DEBUG:
    if os.environ.get("KENT_DATA_DIR"):
        # Isolated test servers: a key for this run, never written anywhere.
        SECRET_KEY = secrets.token_urlsafe(50)
    else:
        # Local development: one key kept in the ignored data directory. A new
        # key on every restart (the dev server restarts on each code change)
        # would end every staff session, since staff sessions are signed with it.
        _secret_file = REPO_DIR / "database" / "local" / ".django-secret"
        if _secret_file.exists():
            SECRET_KEY = _secret_file.read_text(encoding="utf-8").strip()
        if len(SECRET_KEY) < 50:
            _secret_file.parent.mkdir(parents=True, exist_ok=True)
            SECRET_KEY = secrets.token_urlsafe(50)
            _secret_file.write_text(SECRET_KEY, encoding="utf-8")
if not SECRET_KEY:
    raise RuntimeError("DJANGO_SECRET_KEY is required when KENT_DEBUG=false")

# ---------- Files ----------
# Product photos uploaded by staff, review screenshots, customer order files
# and the home page video (see files/). On disk under KENT_DATA_DIR
# (database/local; the isolated browser tests use their own), or in Supabase
# Storage on the live site (KENT_MEDIA_STORAGE=supabase).
if os.environ.get("KENT_DATA_DIR"):
    KENT_DATA_DIR = Path(os.environ["KENT_DATA_DIR"]).resolve()
elif _RUNNING_TESTS:
    import tempfile

    import atexit
    import shutil

    # `manage.py test`: a throwaway folder, never the real files.
    KENT_DATA_DIR = Path(tempfile.mkdtemp(prefix="kent-test-files-"))
    atexit.register(shutil.rmtree, KENT_DATA_DIR, True)
else:
    KENT_DATA_DIR = REPO_DIR / "database" / "local"
KENT_UPLOADS_DIR = (
    Path(os.environ["KENT_UPLOADS_DIR"]).resolve() if os.environ.get("KENT_UPLOADS_DIR") and not _RUNNING_TESTS
    else KENT_DATA_DIR / "uploads"
)
# Product photos imported from Shopify (database/media in development, filled
# by `npm run media:download`; Supabase product-images/media/ on the live site).
KENT_IMPORTED_MEDIA_DIR = Path(
    os.environ.get("KENT_IMPORTED_MEDIA_DIR") or REPO_DIR / "database" / "media"
).resolve()
KENT_MEDIA_STORAGE = os.environ.get("KENT_MEDIA_STORAGE", "").strip() or "local"
if KENT_MEDIA_STORAGE not in ("local", "supabase"):
    raise RuntimeError(f'Unknown KENT_MEDIA_STORAGE "{KENT_MEDIA_STORAGE}"')
# Supabase is never used by tests (`manage.py test`, or KENT_DATA_DIR).
KENT_SUPABASE = None
if KENT_MEDIA_STORAGE == "supabase" and not _RUNNING_TESTS and not os.environ.get("KENT_DATA_DIR"):
    _url = os.environ.get("KENT_SUPABASE_URL", "").strip().rstrip("/")
    _key = os.environ.get("KENT_SUPABASE_SECRET_KEY", "").strip()
    if not _url or not _key:
        raise RuntimeError("KENT_MEDIA_STORAGE=supabase needs KENT_SUPABASE_URL and KENT_SUPABASE_SECRET_KEY")
    KENT_SUPABASE = {"url": _url, "key": _key}

# Sign in with Google (OAuth client from Google Cloud). Without both values
# the storefront hides the Google button.
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()

# Email (account confirmation and password reset codes). Any SMTP server:
# a Gmail account with an app password now, the domain's mailbox later.
# Without EMAIL_HOST, development prints emails in the Django terminal.
EMAIL_HOST = os.environ.get("EMAIL_HOST", "").strip()
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "").strip()
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "").replace(" ", "")
# Port 465 (Hostinger and others) uses SSL from the start; 587 uses STARTTLS.
EMAIL_USE_SSL = os.environ.get("EMAIL_USE_SSL", "true" if EMAIL_PORT == 465 else "false").lower() == "true"
EMAIL_USE_TLS = not EMAIL_USE_SSL and os.environ.get("EMAIL_USE_TLS", "true").lower() == "true"
EMAIL_TIMEOUT = 15
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "").strip() or (
    f"Kent Fine Touch <{EMAIL_HOST_USER}>" if EMAIL_HOST_USER else "Kent Fine Touch <no-reply@localhost>"
)
EMAIL_BACKEND = os.environ.get("KENT_EMAIL_BACKEND", "").strip() or (
    "django.core.mail.backends.smtp.EmailBackend"
    if EMAIL_HOST or not DEBUG
    else "django.core.mail.backends.console.EmailBackend"
)
EMAIL_FILE_PATH = os.environ.get("KENT_EMAIL_FILE_PATH", "").strip() or None

# Emailed confirmation codes ("confirm your email", "forgot password") are on
# once an email account is set (EMAIL_HOST), or when forced with
# KENT_EMAIL_CODES=true/false. While off, accounts sign in straight away.
_codes = os.environ.get("KENT_EMAIL_CODES", "").strip().lower()
KENT_EMAIL_CODES = _codes == "true" if _codes in ("true", "false") else bool(EMAIL_HOST)

# Store accounts with a password must use one of these email providers.
# (Google sign-in accepts any address Google has verified.)
KENT_EMAIL_DOMAINS = ("gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com")
# Development tests only: extra domains accepted (example.com, example.org).
KENT_EXTRA_EMAIL_DOMAINS = tuple(
    d.strip().lower() for d in os.environ.get("KENT_EXTRA_EMAIL_DOMAINS", "").split(",") if d.strip()
)
if KENT_EXTRA_EMAIL_DOMAINS and not DEBUG:
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured("KENT_EXTRA_EMAIL_DOMAINS is for development tests only.")

# Per-address limits on sign-in, sign-up and the contact form
# (kent/throttle.py). Only development tests may switch them off.
KENT_RATE_LIMITS = os.environ.get("KENT_RATE_LIMITS", "on").strip().lower() != "off"
if not KENT_RATE_LIMITS and not DEBUG:
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured("KENT_RATE_LIMITS=off is for development tests only.")

# Isolated browser tests only: accounts at this domain are confirmed without
# a code, so the older account tests keep working. Refused in production.
KENT_TEST_AUTOVERIFY_DOMAIN = os.environ.get("KENT_TEST_AUTOVERIFY_DOMAIN", "").strip().lower()
if KENT_TEST_AUTOVERIFY_DOMAIN and not DEBUG:
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured("KENT_TEST_AUTOVERIFY_DOMAIN is for development tests only.")

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost").split(",")
    if h.strip()
]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "accounts",
    "catalog",
    "commerce",
    "files",
    "web",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "kent.throttle.RateLimitMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# One sign-in check for both doors (see accounts/backends.py).
AUTHENTICATION_BACKENDS = ["accounts.backends.StaffBackend"]

# Django Administration (Super Admins only) lives at an unguessable path.
# The React build Django serves page addresses from (documentation/REACT_MIGRATION.md).
KENT_WEB_INDEX = Path(os.environ.get("KENT_WEB_DIST") or REPO_DIR / "frontend" / "dist") / "index.html"
# Development and browser tests: Django also serves the build's own files
# (/assets, /brand, /fonts, /home). On the live server OpenLiteSpeed does.
KENT_SERVE_WEB_BUILD = os.environ.get("KENT_SERVE_WEB_BUILD", "1" if DEBUG else "") == "1"
# The approved HTTPS origin for canonical addresses; indexing stays off (web/seo.py).
KENT_SITE_URL = os.environ.get("KENT_SITE_URL", "")
KENT_ADMIN_PATH = os.environ.get("KENT_ADMIN_PATH", "kent-admin/").strip("/") + "/"
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
SESSION_COOKIE_AGE = 8 * 60 * 60
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Strict"
CSRF_COOKIE_SAMESITE = "Strict"
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

ROOT_URLCONF = "kent.urls"
WSGI_APPLICATION = "kent.wsgi.application"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    }
]

DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{(REPO_DIR / 'database' / 'local' / 'kent.sqlite3').as_posix()}",
        conn_max_age=60,
        # Neon requires TLS; harmless for SQLite (ignored).
        ssl_require=os.environ.get("DATABASE_URL", "").startswith("postgres"),
    )
}
if DATABASES["default"]["ENGINE"] == "django.db.backends.postgresql":
    # Neon's pooled connection (PgBouncer, transaction mode) cannot keep
    # server-side cursors open between transactions.
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True
if DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3":
    # SQLite allows one writer at a time. A transaction that read first and
    # then writes fails at once ("database is locked") when another writer got
    # there first. IMMEDIATE takes the write turn when the transaction starts,
    # so simultaneous checkouts wait their turn (up to 20 s) instead of failing.
    # PostgreSQL locks rows, not the whole database, and ignores this.
    DATABASES["default"].setdefault("OPTIONS", {}).update(
        {"transaction_mode": "IMMEDIATE", "timeout": 20}
    )

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Customer passwords (Django's PBKDF2 hasher by default).
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
     "OPTIONS": {"user_attributes": ("email", "first_name", "last_name")}},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
     "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Payment methods that actually work. Cash on delivery needs no provider;
# others stay off until their providers are connected and verified.
KENT_PAYMENT_METHODS = ["cod"]
PAYMOB_MODE = os.environ.get("PAYMOB_MODE", "").strip().lower()
PAYMOB_SITE_URL = os.environ.get("PAYMOB_SITE_URL", "").strip()
PAYMOB_PUBLIC_KEY = os.environ.get("PAYMOB_PUBLIC_KEY", "").strip()
PAYMOB_SECRET_KEY = os.environ.get("PAYMOB_SECRET_KEY", "").strip()
PAYMOB_HMAC_SECRET = os.environ.get("PAYMOB_HMAC_SECRET", "").strip()
PAYMOB_INTEGRATION_IDS = os.environ.get("PAYMOB_INTEGRATION_IDS", "").strip()
LANGUAGE_CODE = "ar"
TIME_ZONE = "Africa/Cairo"
USE_I18N = True
USE_TZ = True

REST_FRAMEWORK = {
    # Identity from Django's signed cookies (kent/auth.py). A view that names
    # no permission is closed to everyone.
    "DEFAULT_AUTHENTICATION_CLASSES": ["kent.auth.BrowserAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["kent.permissions.Closed"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "UNAUTHENTICATED_USER": None,
    "EXCEPTION_HANDLER": "kent.errors.exception_handler",
}

# JSON bodies: a checkout carries customers' logos as data URLs (up to 1 MB
# each). Uploaded files (multipart) are not counted here.
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024

# POSTs from other servers, not browsers: no Origin check (Paymob signs its
# webhook with HMAC, checked by the view).
KENT_ORIGIN_EXEMPT = frozenset({"/api/paymob/webhook"})

# Live site: errors go to the server's error log (stderr). Django's own
# default writes nothing when DEBUG is off.
if not DEBUG:
    LOGGING = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"line": {"format": "{asctime} {levelname} {name}: {message}", "style": "{"}},
        "handlers": {
            "stderr": {"class": "logging.StreamHandler", "formatter": "line"},
            "null": {"class": "logging.NullHandler"},
        },
        "root": {"handlers": ["stderr"], "level": "WARNING"},
        "loggers": {
            "django": {"handlers": ["stderr"], "level": "WARNING", "propagate": False},
            # Failures only: not every 404 or refused sign-in.
            "django.request": {"handlers": ["stderr"], "level": "ERROR", "propagate": False},
            # Bots that ask for other host names.
            "django.security.DisallowedHost": {"handlers": ["null"], "propagate": False},
        },
    }

SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
if not DEBUG:
    SECURE_SSL_REDIRECT = os.environ.get("KENT_SSL_REDIRECT", "true") == "true"
    SECURE_HSTS_SECONDS = 31536000
