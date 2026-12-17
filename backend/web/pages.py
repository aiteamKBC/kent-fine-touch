"""The site's pages. Django answers every page address with the React app's
index.html, with that page's title, description and search-engine tags
already in <head>, and makes the page redirects (signed-in or signed-out
visitors, retired addresses).

OpenLiteSpeed serves the React build's own files (/assets, /brand, /fonts)
directly; every other address comes here. See
documentation/DEPLOY_OPENLITESPEED.md.
"""

import re

from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect
from django.views.decorators.http import require_safe

from catalog.storefront import public_by_handle, public_products
from commerce.models import Customer
from kent import browser_session as sessions

from . import seo

LOCALE = "ar"
SUPPORTING_PAGES = ("login", "register", "forgot-password", "reset-password", "checkout", "order-confirmation",
                    "account", "tracking", "returns", "about", "contact", "faq", "policies")
SECTIONS = {"account": ("profile", "addresses", "orders"), "policies": ("privacy", "terms", "returns")}
PUBLIC_SUPPORTING = {"about": "about", "contact": "contact", "faq": "faq"}
SAFE_NEXT = ("checkout", "account", "account/orders")

# Used when the React build is missing (development before the first build).
FALLBACK = """<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <!--kent-head-->
  </head>
  <body><div id="root"></div></body>
</html>
"""
_shell = {"mtime": None, "html": FALLBACK}


def shell():
    """The built index.html, re-read when a new build replaces it."""
    path = settings.KENT_WEB_INDEX
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return FALLBACK
    if _shell["mtime"] != mtime:
        _shell.update(mtime=mtime, html=path.read_text(encoding="utf-8"))
    return _shell["html"]


DEFAULT_TAGS = re.compile(
    r"\s*(<title>.*?</title>|<meta\s+name=\"(?:description|robots|referrer)\"[^>]*>)", re.S | re.I,
)


def render(head, status=200):
    html = DEFAULT_TAGS.sub("", shell())
    tags = seo.render_head(head)
    if "<!--kent-head-->" in html:
        html = html.replace("<!--kent-head-->", tags, 1)
    else:
        html = html.replace("</head>", f"    {tags}\n  </head>", 1)
    response = HttpResponse(html, status=status, content_type="text/html; charset=utf-8")
    # Pages depend on the visitor's cookies (redirects) and on live data.
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def not_found(request=None, *args, **kwargs):
    return render(seo.excluded(), status=404)


def go(url, status=307):
    response = HttpResponseRedirect(url)
    response.status_code = status
    response["Cache-Control"] = "no-store"
    return response


def signed_in(request):
    customer = sessions.customer_from_cookie(request)
    return bool(customer) and Customer.objects.filter(pk=customer, is_active=True).exists()


# ---------- Addresses ----------
@require_safe
def root(request):
    return go(f"/{LOCALE}")


@require_safe
def english(request, rest=""):
    """English was retired: old links keep working in Arabic."""
    query = request.META.get("QUERY_STRING", "")
    return go(f"/ar{rest or ''}" + (f"?{query}" if query else ""), 308)


@require_safe
def store(request, rest=""):
    parts = rest.split("/") if rest else []
    if rest.endswith("/"):
        query = request.META.get("QUERY_STRING", "")
        return go(f"/{LOCALE}/{rest.rstrip('/')}".rstrip("/") + (f"?{query}" if query else ""), 308)
    if not parts:
        return render(seo.page_head("home"))
    first = parts[0]
    if len(parts) == 1:
        if first == "products":
            return render(seo.page_head("products"))
        if first in ("search", "cart"):
            return render(seo.private_head(first))
        if first == "wishlist":
            # The wishlist was removed (owner decision); old links open the products.
            return go(f"/{LOCALE}/products")
        if first in SUPPORTING_PAGES:
            return supporting(request, first)
    if len(parts) == 2:
        if first == "category" and parts[1] in seo.CATEGORY_PAGES:
            return render(seo.page_head(seo.CATEGORY_PAGES[parts[1]]))
        if first == "product":
            product = public_by_handle(parts[1])
            return render(seo.product_head(seo.seo_product(product))) if product else not_found()
        if parts[1] in SECTIONS.get(first, ()):
            if first == "account" and not signed_in(request):
                return go(f"/{LOCALE}/login?next=" + ("account/orders" if parts[1] == "orders" else "account"))
            return render(seo.private_head(first))
    return not_found()


def supporting(request, page):
    """Information, account and checkout pages, and who may open them."""
    if page in PUBLIC_SUPPORTING:
        return render(seo.page_head(PUBLIC_SUPPORTING[page]))
    customer = signed_in(request)
    if page in ("login", "register"):
        following = request.GET.get("next")
        following = following if following in SAFE_NEXT else ""
        if customer:
            return go(f"/{LOCALE}/{following or 'account'}")
    elif page in ("forgot-password", "reset-password"):
        # One page for the whole reset; the old reset address leads to it.
        if customer:
            return go(f"/{LOCALE}/account")
        if page == "reset-password":
            return go(f"/{LOCALE}/forgot-password")
    elif page == "checkout" and not customer and request.GET.get("guest") != "1":
        # Signed out: the sign-in page offers an account or buying as a guest.
        return go(f"/{LOCALE}/login?next=checkout")
    elif page == "order-confirmation" and request.GET.get("key"):
        # A guest's order link: the key in it stays off other sites.
        return render({**seo.private_head(page), "referrer": "no-referrer"})
    elif page in ("order-confirmation", "account") and not customer:
        return go(f"/{LOCALE}/login?next=account")
    elif page == "tracking":
        # "Track an order" is the account's order list, on any device.
        return go(f"/{LOCALE}/account/orders" if customer else f"/{LOCALE}/login?next=account/orders")
    return render(seo.private_head(page))


@require_safe
def staff_page(request):
    return render(seo.excluded(f"لوحة الإدارة | {seo.SITE_NAME}"))


@require_safe
def staff_invite(request, token):
    return render(seo.excluded(f"دعوة إلى لوحة الإدارة · {seo.SITE_NAME}", referrer="no-referrer"))


# ---------- Search engines ----------
@require_safe
def robots(request):
    response = HttpResponse(seo.robots_txt(), content_type="text/plain; charset=utf-8")
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_safe
def sitemap(request):
    products = [seo.seo_product(x) for x in public_products()] if seo.indexing() else []
    response = HttpResponse(seo.sitemap_xml(products), content_type="application/xml; charset=utf-8")
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response
