"""Search-engine rules (web/seo.py and web/pages.py).

The site is Arabic-only (seo.LOCALES): no English address is ever published. Indexing and offers are
locked off in code; the rules for after launch are checked with
mock.patch.dict(seo.POLICY, ...) and an explicit KENT_SITE_URL.
"""

import json
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from unittest import mock

from django.conf import settings
from django.test import SimpleTestCase, TestCase, override_settings

from catalog.models import Product

from . import seo

SITE = "https://store.example.test"
launched = override_settings(KENT_SITE_URL=SITE + "/")
indexing_on = mock.patch.dict(seo.POLICY, indexing=True)


def variant(**values):
    return {
        "price": 1250.5, "inventory": 3, "tracker": "shopify", "policy": "deny", "incomplete": False,
        "options": [{"name": "Color", "value": "Brown"}], **values,
    }


def product(**values):
    """A synthetic product as seo_product() hands it to the head/JSON-LD code."""
    return {
        "handle": "طقم-مكتب",
        "title": {"ar": "طقم مكتب حقيقي", "en": "Actual desk set"},
        "description": {"ar": "<p>خشب &amp; جلد</p>", "en": "<p>Wood &amp; leather</p>"},
        "images": ["/media/real-photo.webp"],
        "variants": [variant()],
        "attributes": {"Material": "wood; leather", "Color": "brown"},
        **values,
    }


def stored(pid, handle, status="Active", deleted=False, title="طقم"):
    return Product.objects.create(
        id=pid, handle=handle, title_ar=title, status=status, category="crystal",
        deleted_at=datetime(2026, 12, 1, tzinfo=timezone.utc) if deleted else None,
    )


def locs(xml):
    root = ET.fromstring(xml)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    return [e.text for e in root.findall("s:url/s:loc", ns)]


# ---------- Domain ----------
class DomainRules(SimpleTestCase):
    def test_domain_is_explicit_and_normalized(self):
        # TS: "domain is explicit, normalized and never inferred from Shopify, localhost or request hosts"
        with override_settings(KENT_SITE_URL=""):
            self.assertIsNone(seo.site_url())
            with indexing_on:
                # Indexing without an approved domain fails closed.
                self.assertFalse(seo.indexing())
                self.assertEqual(seo.robots_txt(), "User-agent: *\nDisallow: /\n")
        with launched:
            self.assertEqual(seo.site_url(), SITE)

    def test_bad_domains_are_refused(self):
        # TS: "domain configuration rejects credentials, HTTP, local IPs, paths and injected directives"
        for bad in (
            "http://store.example.test", "https://localhost", "https://127.0.0.1", "https://10.0.0.1",
            "https://[::1]", "https://user:password@store.example.test", "https://store.example.test/path",
            "https://store.example.test?x=1", "https://store.example.test#fragment",
            "https://store.example.test:3000", "https://bad&host.example",
            "https://store.example.test\nSitemap: https://evil.example",
        ):
            with override_settings(KENT_SITE_URL=bad), self.assertRaises(ValueError, msg=repr(bad)):
                seo.site_url()


class RequestHostTests(TestCase):
    def test_request_host_never_becomes_the_domain(self):
        with override_settings(ALLOWED_HOSTS=["kentwnl.com"], KENT_SITE_URL=""), indexing_on:
            page = self.client.get("/ar", HTTP_HOST="kentwnl.com").content.decode()
            robots = self.client.get("/robots.txt", HTTP_HOST="kentwnl.com").content.decode()
        self.assertNotIn("canonical", page)
        self.assertNotIn("kentwnl.com", page)
        self.assertEqual(robots, "User-agent: *\nDisallow: /\n")


# ---------- Addresses ----------
class AddressRules(SimpleTestCase):
    def test_canonical_addresses_are_arabic_only(self):
        # TS: "canonical and reciprocal hreflang links ..." / "Arabic-only publishing excludes English"
        with launched:
            self.assertEqual(seo.canonical_url("ar", handle="طقم-مكتب"), SITE + "/ar/product/%D8%B7%D9%82%D9%85-%D9%85%D9%83%D8%AA%D8%A8")
            self.assertEqual(seo.canonical_url("ar", page="home"), SITE + "/ar")
            self.assertIsNone(seo.canonical_url("en", page="home"))
            self.assertIsNone(seo.canonical_url("en", handle="طقم-مكتب"))
        with override_settings(KENT_SITE_URL=""):
            self.assertIsNone(seo.canonical_url("ar", page="home"))

    def test_only_allowlisted_pages_and_valid_handles(self):
        # TS: "URL helpers accept only allowlisted pages and a single validated product handle"
        for handle in ("../admin", "hello/world", "%2fadmin", "", "x?token=secret", "x#fragment", "<script>"):
            with self.assertRaises(ValueError, msg=handle):
                seo.localized_path("ar", handle=handle)
        for page in ("account", "__proto__"):
            with self.assertRaises(KeyError, msg=page):
                seo.localized_path("ar", page=page)

    def test_public_image_addresses(self):
        # TS: "images use actual HTTPS or public media URLs, without accepting private paths or scheme injection"
        with launched:
            self.assertEqual(seo.public_image_url("/media/photo.webp"), SITE + "/media/photo.webp")
            self.assertEqual(seo.public_image_url("https://cdn.shopify.com/photo.jpg?v=1&x=2"),
                             "https://cdn.shopify.com/photo.jpg?v=1&x=2")
            for bad in ("javascript:alert(1)", "data:image/svg+xml,secret", "//evil.example/x.jpg",
                        "/database/local/imported.json", "/media/../api/private",
                        "https://user:secret@cdn.example.test/x.jpg"):
                self.assertIsNone(seo.public_image_url(bad), bad)


# ---------- robots.txt and the sitemap ----------
class RobotsRules(SimpleTestCase):
    def test_closed_without_launch(self):
        # TS: "unconfigured and explicitly non-indexable deployments produce no sitemap URLs and robots Disallow all"
        for site in ("", SITE):
            with override_settings(KENT_SITE_URL=site):
                self.assertEqual(seo.robots_txt(), "User-agent: *\nDisallow: /\n")
                self.assertEqual(locs(seo.sitemap_xml([product()])), [])

    def test_launched_robots_excludes_private_addresses(self):
        # TS: "production robots excludes admin/API and localized private exact, subtree and query URLs"
        with launched, indexing_on:
            robots = seo.robots_txt()
        self.assertIn("Allow: /\n", robots)
        self.assertIn(f"Sitemap: {SITE}/sitemap.xml", robots)
        for route in ("/admin", "/api", "/account", "/ar/account", "/en/account", "/ar/reset-password",
                      "/en/reset-password", "/ar/checkout", "/en/cart", "/ar/search", "/en/policies"):
            for suffix in ("$", "/", "?"):
                self.assertIn(f"Disallow: {route}{suffix}\n", robots, route + suffix)
        self.assertNotIn("Disallow: /ar/product", robots)
        self.assertNotIn("Disallow: /_next", robots)

    def test_sitemap_xml_shape(self):
        # TS: "sitemap is valid UTF-8 XML with canonical links and language namespaces, without invented timestamps"
        # and "sitemap never publishes private flows, search results or unapproved policy placeholders"
        with launched, indexing_on:
            xml = seo.sitemap_xml([product()])
            expected = seo.canonical_url("ar", handle=product()["handle"])
        self.assertTrue(xml.startswith('<?xml version="1.0" encoding="UTF-8"?>'))
        self.assertIn('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"', xml)
        self.assertIn('xmlns:xhtml="http://www.w3.org/1999/xhtml"', xml)
        urls = locs(xml)
        self.assertEqual(len(urls), len(seo.PUBLIC_PAGES) + 1)
        self.assertEqual(len(set(urls)), len(urls))
        self.assertEqual(urls[-1], expected)
        for name in ("lastmod", "priority", "changefreq", "hreflang", "/en"):
            self.assertNotIn(name, xml)
        for url in urls:
            self.assertTrue(url.startswith(SITE + "/ar"), url)
            for private in ("admin", "api", "account", "cart", "wishlist", "checkout", "login", "search",
                            "policies", "tracking", "returns"):
                self.assertNotIn(private, url.split("/"), url)


class SitemapViewRules(TestCase):
    def test_only_visible_products_and_fresh_on_every_request(self):
        # TS: "sitemap includes only Active non-deleted products, including exhausted stock and zero-price
        # review records" and "deferred handlers load a fresh catalog per request"
        stored("p1", "visible")
        stored("p2", "hidden-secret", status="Hidden")
        stored("p3", "deleted-secret", deleted=True)
        with launched, indexing_on:
            r = self.client.get("/sitemap.xml")
            self.assertEqual(r["Content-Type"], "application/xml; charset=utf-8")
            self.assertEqual(r["Cache-Control"], "no-store")
            body = r.content.decode()
            self.assertIn("/ar/product/visible<", body)
            self.assertNotIn("secret", body)
            Product.objects.filter(pk="p1").update(status="Hidden", updated_at=datetime.now(timezone.utc))
            self.assertNotIn("/product/", self.client.get("/sitemap.xml").content.decode())

    def test_unlaunched_sitemap_never_reads_the_catalog(self):
        # TS: "unconfigured handlers do not read the administrative catalog and do not leak a guessed domain"
        with mock.patch("web.pages.public_products", side_effect=AssertionError("catalog read")):
            body = self.client.get("/sitemap.xml").content.decode()
        self.assertEqual(locs(body), [])
        self.assertEqual(self.client.get("/robots.txt").content.decode(), "User-agent: *\nDisallow: /\n")

    def test_product_without_a_title_is_not_published(self):
        # A product with no Arabic title has nothing to publish yet.
        stored("p4", "untitled", title="")
        with launched, indexing_on:
            body = self.client.get("/sitemap.xml").content.decode()
        self.assertNotIn("/product/untitled", body)


# ---------- Page head ----------
class HeadRules(SimpleTestCase):
    def test_product_head(self):
        # TS: "bilingual metadata uses independent fields, safe descriptions and locale-aware sharing metadata"
        with launched, indexing_on:
            head = seo.product_head(product())
            canonical = seo.canonical_url("ar", handle=product()["handle"])
            listing = json.dumps(seo.page_head("products"), ensure_ascii=False)
        self.assertEqual(head["title"], "طقم مكتب حقيقي | Kent Fine Touch")
        self.assertEqual(head["description"], "طقم مكتب حقيقي: خشب & جلد")
        self.assertEqual(head["og"]["description"], "خشب & جلد")
        self.assertEqual(head["canonical"], canonical)
        self.assertEqual(head["og"]["locale"], "ar_EG")
        self.assertEqual(head["robots"], "index, follow")
        self.assertIn("جميع المنتجات", listing)

    def test_products_sharing_a_description_get_their_own_snippet(self):
        black, brown = (seo.product_head(product(title={"ar": t, "en": ""})) for t in ("طقم أسود", "طقم بني"))
        self.assertNotEqual(black["description"], brown["description"])
        bare = seo.product_head(product(title={"ar": "طقم بني", "en": ""}, description={"ar": "", "en": ""}))
        self.assertEqual(bare["description"], "طقم بني")

    def test_share_image(self):
        """Public pages share the store's picture; a product never borrows it."""
        self.assertTrue((settings.BASE_DIR.parent / "frontend/public" / seo.SHARE_IMAGE.lstrip("/")).is_file())
        with launched:
            for page in seo.PUBLIC_PAGES:
                head = seo.page_head(page)
                self.assertEqual(head["og_images"], [SITE + seo.SHARE_IMAGE], page)
                self.assertEqual(head["twitter"]["card"], "summary_large_image", page)
            self.assertNotIn("og_images", seo.product_head(product(images=[])))
        with override_settings(KENT_SITE_URL=""):
            self.assertNotIn("og_images", seo.page_head("home"))

    def test_missing_english_falls_back_to_arabic(self):
        # TS: "missing English content uses Arabic source without generating translations or specifications"
        value = product(title={"ar": "عنوان أصلي", "en": ""}, description={"ar": "<p>وصف أصلي فقط</p>", "en": ""})
        with launched, indexing_on:
            head = seo.product_head(value, "en")
        self.assertEqual(head["title"], "عنوان أصلي | Kent Fine Touch")
        self.assertEqual(head["description"], "عنوان أصلي: وصف أصلي فقط")

    def test_private_pages(self):
        # TS integration: "private pages never inherit canonical, alternate links or public sharing data"
        for page in ("cart", "wishlist", "search", "account", "login", "checkout", "policies", "__proto__"):
            with launched, indexing_on:
                head = seo.private_head(page)
            self.assertEqual(head["robots"], "noindex, nofollow", page)
            for key in ("canonical", "og", "twitter", "og_images", "json_ld"):
                self.assertNotIn(key, head, page)
            self.assertIn("Kent Fine Touch", head["title"])

    def test_plain_text(self):
        # TS: "plain metadata text parses entities and HTML while excluding executable or hidden elements"
        from catalog.presentation import plain_text

        self.assertEqual(
            plain_text("<style>secret</style><p>خشب &amp; جلد</p><script>bad()</script><p>تفاصيل</p>"),
            "خشب & جلد تفاصيل",
        )
        self.assertLessEqual(len(plain_text("😀" * 100, 12)), 12)
        self.assertNotIn("secret", plain_text("<iframe>secret</iframe><p>visible</p>"))


class HiddenProductPageRules(TestCase):
    def test_hidden_and_deleted_products_have_no_head(self):
        # TS: "hidden/deleted products have no indexable metadata, product names, canonical links or JSON-LD"
        stored("p1", "hidden-one", status="Hidden", title="اسم سري مخفي")
        stored("p2", "deleted-one", deleted=True, title="اسم سري محذوف")
        with launched, indexing_on:
            for handle in ("hidden-one", "deleted-one"):
                r = self.client.get(f"/ar/product/{handle}")
                text = r.content.decode().split("</head>")[0]
                self.assertEqual(r.status_code, 404, handle)
                self.assertIn('content="noindex, nofollow"', text)
                for absent in ("اسم سري", "canonical", "application/ld+json", "og:"):
                    self.assertNotIn(absent, text, handle)


# ---------- JSON-LD ----------
class JsonLdRules(SimpleTestCase):
    def test_public_content_only(self):
        # TS: "Product JSON-LD contains real public content only, without private source, fake reviews or identifiers"
        value = {**product(), "source": {"rows": [{"Cost per item": "private-cost-secret"}]}, "sku": "private-sku"}
        with launched, indexing_on:
            data = seo.product_json_ld(value)
        encoded = json.dumps(data, ensure_ascii=False)
        self.assertEqual(data["@type"], "Product")
        self.assertEqual(data["name"], value["title"]["ar"])
        self.assertEqual(data["image"], [SITE + "/media/real-photo.webp"])
        for absent in ("private-cost-secret", "private-sku", "aggregateRating", "review", "gtin", "mpn",
                       "shippingDetails", "hasMerchantReturnPolicy", "priceValidUntil"):
            self.assertNotIn(absent, encoded, absent)
        self.assertNotIn("offers", data)  # offers stay off until launch is approved
        with override_settings(KENT_SITE_URL=""):
            self.assertIsNone(seo.product_json_ld(value))

    def test_offers_when_opted_in(self):
        # TS: "explicit offer opt-in preserves actual EGP prices and stock configuration; zero/incomplete variants are omitted"
        value = product(variants=[
            variant(), variant(inventory=0), variant(inventory=-2, tracker=""),
            variant(inventory=-2, policy="continue"), variant(price=0), variant(price=-10),
            variant(incomplete=True),
            variant(options=[{"name": "Color", "value": ""}]),
        ])
        with launched, indexing_on, mock.patch.dict(seo.POLICY, offers=True):
            offers = seo.product_json_ld(value)["offers"]
            url = seo.canonical_url("ar", handle=value["handle"])
        prices = [o["price"] for o in offers]
        self.assertEqual(
            [o["availability"].rsplit("/", 1)[-1] for o in offers if o["price"] == "1250.5"],
            ["InStock", "OutOfStock", "InStock", "BackOrder"],
        )
        self.assertTrue(all(o["priceCurrency"] == "EGP" and o["url"] == url for o in offers))
        self.assertEqual(prices, ["1250.5"] * 4)

    def test_non_finite_price_has_no_offer(self):
        # A price that is not a finite number never becomes an offer.
        with launched, indexing_on, mock.patch.dict(seo.POLICY, offers=True):
            data = seo.product_json_ld(product(variants=[variant(price=float("inf"))]))
        self.assertNotIn("offers", data)

    def test_serialization_escapes_script_terminators(self):
        # TS: "JSON-LD serialization escapes script terminators and Unicode separators without changing source values"
        dangerous = {"@type": "Product", "name": '</script><script>alert("bad")</script>&  '}
        script = seo.json_ld_script(dangerous)
        body = script[len('<script type="application/ld+json">'):-len("</script>")]
        self.assertNotIn("</script>", body)
        self.assertNotIn(" ", body)
        self.assertNotIn(" ", body)
        self.assertEqual(json.loads(body), dangerous)
