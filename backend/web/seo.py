"""Search-engine output: page titles and descriptions, robots.txt, the
sitemap and product JSON-LD.

Launch is NOT approved: indexing and price offers stay off whatever the
environment says. Change POLICY only after the owner approves the domain and
the launch. KENT_SITE_URL (an explicit HTTPS origin, never the request's Host)
only adds canonical addresses and JSON-LD, for checking a staging site.
"""

import json
import math
import re
from html import escape
from urllib.parse import quote, urlsplit

from django.conf import settings

from catalog import presentation as p
from files.storage import media_index

LOCALES = ("ar",)
POLICY = {"indexing": False, "offers": False}
SITE_NAME = "Kent Fine Touch"
DEFAULT_TITLE = "Kent Fine Touch | لمسة تليق بمكتبك"
DEFAULT_DESCRIPTION = "أطقم مكتب وإكسسوارات وستاندات كريستال من كِنت فاين تاتش."
# Shown when a page without photos of its own is shared (1200x630, in frontend/public).
SHARE_IMAGE = "/brand/share.jpg"
OG_LOCALES = {"ar": "ar_EG", "en": "en_EG"}

PUBLIC_PAGES = {
    "home": ("", "أطقم مكتب وإكسسوارات وكريستال",
             "تصفح أطقم المكتب والإكسسوارات وستاندات الكريستال من كِنت فاين تاتش."),
    "products": ("products", "جميع المنتجات",
                 "تصفح كتالوج كِنت فاين تاتش وصور المنتجات وخياراتها وأسعارها المتاحة."),
    "officeSets": ("category/office-sets", "أطقم المكتب",
                   "تصفح أطقم المكتب واطلع على الصور والخامات والمكونات المذكورة لكل منتج."),
    "accessories": ("category/accessories", "إكسسوارات المكتب",
                    "تصفح قطع وإكسسوارات المكتب وتعرّف على تفاصيل كل منتج."),
    "crystal": ("category/crystal", "ستاندات الكريستال",
                "تصفح ستاندات وساعات الكريستال وصورها وخياراتها المتاحة."),
    "about": ("about", "حكاية كِنت",
              "تعرّف على كِنت فاين تاتش لأطقم المكتب والإكسسوارات وستاندات وساعات الكريستال."),
    "contact": ("contact", "تواصل معنا", "اعثر على معلومات التواصل مع كِنت فاين تاتش للاستفسار عن المنتجات."),
    "faq": ("faq", "الأسئلة الشائعة",
            "اقرأ الإجابات عن اختيار منتجات كِنت فاين تاتش وخيارات التخصيص المعروضة."),
}
CATEGORY_PAGES = {"office-sets": "officeSets", "accessories": "accessories", "crystal": "crystal"}

PRIVATE_TITLES = {
    "cart": "حقيبة التسوق",
    "wishlist": "المفضلة",
    "search": "بحث",
    "account": "حسابي",
    "login": "تسجيل الدخول",
    "register": "إنشاء حساب",
    "forgot-password": "نسيت كلمة المرور",
    "reset-password": "تعيين كلمة مرور جديدة",
    "checkout": "إتمام الطلب",
    "order-confirmation": "تأكيد الطلب",
    "tracking": "تتبع الطلب",
    "returns": "الاستبدال والاسترجاع",
    "policies": "السياسات",
}

HANDLE = re.compile(r"^[\w\-]+$")


# ---------- Configuration ----------
def site_url():
    """The approved HTTPS origin, or None. A bad value stops the server."""
    raw = (getattr(settings, "KENT_SITE_URL", "") or "").strip()
    if not raw:
        return None
    url = urlsplit(raw)
    host = url.hostname or ""
    labels_ok = all(re.fullmatch(r"(?!-)[a-z0-9-]{1,63}(?<!-)", label, re.I) for label in host.split("."))
    if (
        url.scheme != "https" or url.username or url.password or url.path not in ("", "/") or url.query
        or url.fragment or url.port or "." not in host or re.fullmatch(r"\d+(\.\d+){3}", host)
        or not labels_ok or re.match(r"^(localhost|127\.|0\.|\[|.*\.localhost$)", host, re.I)
    ):
        raise ValueError(
            "KENT_SITE_URL must be an explicit HTTPS production origin, without credentials, path, port, query or fragment."
        )
    return f"https://{host.lower()}"


def indexing():
    return POLICY["indexing"] and site_url() is not None


def valid_handle(handle):
    return isinstance(handle, str) and 0 < len(handle) <= 300 and bool(HANDLE.match(handle))


def localized_path(locale, page=None, handle=None):
    if page is not None:
        path = PUBLIC_PAGES[page][0]
    else:
        if not valid_handle(handle):
            raise ValueError("Invalid product handle.")
        path = "product/" + quote(handle, safe="")
    return f"/{locale}" + (f"/{path}" if path else "")


def canonical_url(locale, page=None, handle=None):
    base = site_url()
    if not base or locale not in LOCALES:
        return None
    return base + localized_path(locale, page, handle)


def public_image_url(source):
    base = site_url()
    if not base or not source or source.startswith("//"):
        return None
    if source.startswith("https://"):
        url = urlsplit(source)
        return None if url.username or url.password else source
    if source.startswith(("/media/", "/brand/")) and ".." not in source:
        return base + source
    return None


def seo_text(value, locale):
    return (value.get(locale) or "").strip() or (value.get("ar") or "").strip() or (value.get("en") or "").strip()


# ---------- Products ----------
def seo_product(product):
    """The public product as search engines see it: the reviewed office-set
    copy and galleries, never import data or unreviewed proposals."""
    office = product["category"] == "office-sets"
    compact = product["category"] in ("accessories", "crystal")
    copy = p.office_public_copy(product) if office else product
    if compact:
        description = {"ar": p.detail_copy(product, "ar")["description"],
                       "en": p.detail_copy(product, "en")["description"]}
    else:
        description = copy["description"]
    images = p.office_gallery(product)["product"] if office else \
        p.detail_gallery(product)["product"] if compact else product["images"]
    index = media_index()
    return {
        "handle": product["handle"],
        "title": copy["title"],
        "description": description,
        "images": [p.deliver_url(i["url"], index) for i in images],
        "variants": product["variants"],
        # No attributes: imported Material/Color values are not reviewed, so
        # they never reach search engines.
        "attributes": {},
    }


def _offer(variant, url):
    options = variant.get("options") or []
    price = variant.get("price")
    if variant.get("incomplete") or not isinstance(price, (int, float)) or not math.isfinite(price) or price <= 0 \
            or any(not o["name"].strip() or not o["value"].strip() for o in options):
        return None
    if not variant.get("tracker") or variant.get("inventory", 0) > 0:
        availability = "InStock"
    else:
        availability = "BackOrder" if variant.get("policy") == "continue" else "OutOfStock"
    name = " / ".join(f"{o['name']}: {o['value']}" for o in options if o["value"] != "Default Title")
    offer = {"@type": "Offer", "url": url, "price": _number(price), "priceCurrency": "EGP",
             "availability": f"https://schema.org/{availability}"}
    if name:
        offer["name"] = p.plain_text(name, 300)
    return offer


def _number(value):
    return str(int(value)) if float(value).is_integer() else str(value)


def product_json_ld(product, locale="ar"):
    if not valid_handle(product["handle"]):
        return None
    url = canonical_url(locale, handle=product["handle"])
    name = p.plain_text(seo_text(product["title"], locale), 300)
    if not url or not name:
        return None
    description = p.plain_text(seo_text(product["description"], locale), 5000)
    images = list(dict.fromkeys(u for u in map(public_image_url, product["images"]) if u))
    offers = [o for o in (_offer(v, url) for v in product["variants"]) if o] if POLICY["offers"] else []
    material = p.plain_text(product["attributes"].get("Material", ""), 500)
    color = p.plain_text(product["attributes"].get("Color", ""), 500)
    value = {
        "@context": "https://schema.org", "@type": "Product", "@id": f"{url}#product", "url": url, "name": name,
        "brand": {"@type": "Brand", "name": SITE_NAME},
    }
    for key, item in (("description", description), ("image", images), ("material", material),
                      ("color", color), ("offers", offers)):
        if item:
            value[key] = item
    return value


def json_ld_script(value):
    if not value:
        return ""
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    for char, code in (("<", "\\u003c"), (">", "\\u003e"), ("&", "\\u0026"), (" ", "\\u2028"), (" ", "\\u2029")):
        text = text.replace(char, code)
    return f'<script type="application/ld+json">{text}</script>'


# ---------- Page head ----------
def excluded(title=DEFAULT_TITLE, description=DEFAULT_DESCRIPTION, **extra):
    """Pages kept out of search results: no canonical, images or social cards."""
    return {"title": title, "description": description, "robots": "noindex, nofollow", **extra}


def _head(locale, title, description, canonical, images=()):
    full = f"{title} | {SITE_NAME}"
    robots = "index, follow" if indexing() else "noindex, nofollow"
    head = {"title": full, "description": description, "robots": robots, "canonical": canonical,
            "og": {"type": "website", "site_name": SITE_NAME, "title": full, "description": description,
                   "locale": OG_LOCALES[locale]},
            "twitter": {"card": "summary_large_image" if images else "summary", "title": full,
                        "description": description}}
    if canonical:
        head["og"]["url"] = canonical
    if images:
        head["og_images"] = list(images)
    return head


def page_head(page, locale="ar"):
    _, title, description = PUBLIC_PAGES[page]
    image = public_image_url(SHARE_IMAGE)
    return _head(locale, title, description, canonical_url(locale, page=page), [image] if image else [])


def product_head(product, locale="ar"):
    title = p.plain_text(seo_text(product["title"], locale), 160)
    description = p.plain_text(seo_text(product["description"], locale)) or title
    images = list(dict.fromkeys(u for u in map(public_image_url, product["images"]) if u))[:4]
    head = _head(locale, title, description, canonical_url(locale, handle=product["handle"]), images)
    # Many products share one reviewed description. The name in front (model,
    # colour, pieces) gives each its own search snippet; share cards already
    # show the name above the description.
    if title and not description.startswith(title):
        head["description"] = f"{title}: {description}"
    head["json_ld"] = json_ld_script(product_json_ld(product, locale))
    return head


def private_head(page):
    title = PRIVATE_TITLES.get(page)
    return excluded(f"{title} | {SITE_NAME}" if title else SITE_NAME)


def render_head(head):
    """The <head> tags for a page, every value escaped."""
    e = lambda v: escape(str(v), quote=True)  # noqa: E731
    tags = [f"<title>{e(head['title'])}</title>",
            f'<meta name="description" content="{e(head["description"])}">',
            f'<meta name="robots" content="{e(head["robots"])}">']
    if head.get("referrer"):
        tags.append(f'<meta name="referrer" content="{e(head["referrer"])}">')
    if head.get("canonical"):
        tags.append(f'<link rel="canonical" href="{e(head["canonical"])}">')
    for key, value in (head.get("og") or {}).items():
        tags.append(f'<meta property="og:{key}" content="{e(value)}">')
    for url in head.get("og_images", []):
        tags.append(f'<meta property="og:image" content="{e(url)}">')
    for key, value in (head.get("twitter") or {}).items():
        tags.append(f'<meta name="twitter:{key}" content="{e(value)}">')
    for url in head.get("og_images", []):
        tags.append(f'<meta name="twitter:image" content="{e(url)}">')
    if head.get("json_ld"):
        tags.append(head["json_ld"])
    return "\n    ".join(tags)


# ---------- robots.txt and the sitemap ----------
PRIVATE_ROOTS = ("/admin", "/api", "/private", "/internal")
EXCLUDED_LOCALIZED = ("admin", "api", "private", "internal", "account", "login", "register", "forgot-password",
                      "reset-password", "cart", "wishlist", "checkout", "order-confirmation", "tracking", "returns",
                      "search", "policies")


def robots_txt():
    if not indexing():
        return "User-agent: *\nDisallow: /\n"
    paths = list(PRIVATE_ROOTS)
    paths += [f"/{locale}/{path}" for locale in ("ar", "en") for path in EXCLUDED_LOCALIZED]
    paths += [f"/{path}" for path in EXCLUDED_LOCALIZED]
    lines = ["User-agent: *", "Allow: /"]
    for path in dict.fromkeys(paths):
        lines += [f"Disallow: {path}$", f"Disallow: {path}/", f"Disallow: {path}?"]
    lines += [f"Sitemap: {site_url()}/sitemap.xml", ""]
    return "\n".join(lines)


def sitemap_xml(products=()):
    urls = []
    if indexing():
        # A product without an Arabic title has nothing to publish yet.
        targets = [{"page": page} for page in PUBLIC_PAGES] + \
                  [{"handle": x["handle"]} for x in products
                   if valid_handle(x["handle"]) and p.plain_text(seo_text(x["title"], "ar"), 300)]
        for target in targets:
            for locale in LOCALES:
                url = canonical_url(locale, **target)
                if url and len(url) < 2048 and url not in urls:
                    urls.append(url)
    body = "".join(f"  <url>\n    <loc>{escape(url, quote=True)}</loc>\n  </url>\n" for url in urls)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            f'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n{body}</urlset>\n')
