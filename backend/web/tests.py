"""Page addresses, head tags, redirects and search-engine files
(documentation/REACT_MIGRATION.md, phase 4)."""

import json
import re
import tempfile
from pathlib import Path
from unittest import mock

from django.test import TestCase, override_settings

from accounts.test_browser import Browser
from catalog.tests import PRODUCT, Api, add_product, form

from . import seo

BUILD = """<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>Vite</title><meta name="description" content="build"></head>
<body><div id="root"></div><script type="module" src="/assets/index-abc.js"></script></body></html>"""


def head(response):
    return response.content.decode().split("</head>")[0]


class PageTests(Api):
    def setUp(self):
        add_product()
        folder = Path(tempfile.mkdtemp())
        (folder / "index.html").write_text(BUILD, encoding="utf-8")
        self.enterContext(override_settings(KENT_WEB_INDEX=folder / "index.html"))

    def test_the_build_gets_each_pages_head(self):
        r = self.client.get("/ar")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Cache-Control"], "no-store")
        text = head(r)
        self.assertIn("<title>أطقم مكتب وإكسسوارات وكريستال | Kent Fine Touch</title>", text)
        self.assertIn('<meta name="robots" content="noindex, nofollow">', text)
        self.assertNotIn("Vite", text)
        self.assertNotIn('content="build"', text)
        self.assertNotIn("canonical", text)  # no approved site address
        self.assertIn('/assets/index-abc.js', r.content.decode())

        self.assertIn("<title>أطقم المكتب | Kent Fine Touch</title>", head(self.client.get("/ar/category/office-sets")))
        self.assertIn("<title>حقيبة التسوق | Kent Fine Touch</title>", head(self.client.get("/ar/cart")))
        self.assertIn("<title>السياسات | Kent Fine Touch</title>", head(self.client.get("/ar/policies/privacy")))
        self.assertIn("<title>حكاية كِنت | Kent Fine Touch</title>", head(self.client.get("/ar/about")))
        invite = head(self.client.get("/kent_admin/invite/abc"))
        self.assertIn('<meta name="referrer" content="no-referrer">', invite)

    def test_product_pages(self):
        r = self.client.get("/ar/product/" + PRODUCT["handle"])
        self.assertEqual(r.status_code, 200)
        self.assertIn("طقم اختبار", head(r))
        self.assertNotIn("application/ld+json", head(r))  # needs an approved site address
        with override_settings(KENT_SITE_URL="https://kentfinetouch.example"):
            text = head(self.client.get("/ar/product/" + PRODUCT["handle"]))
        self.assertIn('<link rel="canonical" href="https://kentfinetouch.example/ar/product/', text)
        data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', text).group(1))
        self.assertEqual((data["@type"], data["brand"]["name"]), ("Product", "Kent Fine Touch"))
        self.assertNotIn("offers", data)  # prices stay out until launch is approved
        self.assertIn('content="noindex, nofollow"', text)

    def test_unknown_addresses(self):
        for path in ("/ar/product/لا-يوجد", "/ar/category/shoes", "/ar/about/x", "/ar/policies/other",
                     "/fr", "/anything", "/kent_admin/other"):
            r = self.client.get(path)
            self.assertEqual(r.status_code, 404, path)
            self.assertIn("noindex", head(r))
        hidden = self.call("post", "/api/admin/products", form(id="prd_test_1", status="Hidden"))
        self.assertEqual(hidden.status_code, 200, hidden.content)
        self.assertEqual(self.client.get("/ar/product/" + PRODUCT["handle"]).status_code, 404)
        # API addresses are never answered with a page.
        self.assertNotIn(b"<div id=\"root\">", self.client.get("/api/nothing").content)

    def test_retired_addresses(self):
        r = self.client.get("/")
        self.assertEqual((r.status_code, r["Location"]), (307, "/ar"))
        r = self.client.get("/en/product/x?ref=1")
        self.assertEqual((r.status_code, r["Location"]), (308, "/ar/product/x?ref=1"))
        self.assertEqual(self.client.get("/en")["Location"], "/ar")
        self.assertEqual(self.client.get("/ar/wishlist")["Location"], "/ar/products")
        self.assertEqual(self.client.get("/ar/products/")["Location"], "/ar/products")

    def test_missing_build_still_answers(self):
        with override_settings(KENT_WEB_INDEX=Path(tempfile.mkdtemp()) / "index.html"):
            r = self.client.get("/ar")
        self.assertEqual(r.status_code, 200)
        self.assertIn('<div id="root">', r.content.decode())


@override_settings(KENT_EMAIL_CODES=False, KENT_EXTRA_EMAIL_DOMAINS=("example.com",))
class SignedInRedirectTests(Browser):
    def test_signed_out(self):
        expected = {
            "/ar/checkout": "/ar/login?next=checkout",
            "/ar/account": "/ar/login?next=account",
            "/ar/account/orders": "/ar/login?next=account/orders",
            "/ar/account/addresses": "/ar/login?next=account",
            "/ar/order-confirmation?number=5": "/ar/login?next=account",
            "/ar/tracking": "/ar/login?next=account/orders",
            "/ar/reset-password": "/ar/forgot-password",
        }
        for path, location in expected.items():
            r = self.client.get(path)
            self.assertEqual((r.status_code, r["Location"]), (307, location), path)
        for path in ("/ar/login", "/ar/register?next=checkout", "/ar/forgot-password"):
            self.assertEqual(self.client.get(path).status_code, 200, path)
        # Buying as a guest, and a guest's private order link.
        self.assertEqual(self.client.get("/ar/checkout?guest=1").status_code, 200)
        link = self.client.get("/ar/order-confirmation?number=5&key=abc")
        self.assertEqual(link.status_code, 200)
        self.assertIn('<meta name="referrer" content="no-referrer">', link.content.decode())

    def test_signed_in(self):
        self.send("post", "/api/account/register", {
            "email": "mona@example.com", "password": "Kent-Strong-Pass-2026", "firstName": "منى", "lastName": "علي",
        })
        self.assertEqual(self.client.get("/ar/login")["Location"], "/ar/account")
        self.assertEqual(self.client.get("/ar/login?next=checkout")["Location"], "/ar/checkout")
        self.assertEqual(self.client.get("/ar/login?next=https://evil.example")["Location"], "/ar/account")
        self.assertEqual(self.client.get("/ar/forgot-password")["Location"], "/ar/account")
        self.assertEqual(self.client.get("/ar/tracking")["Location"], "/ar/account/orders")
        for path in ("/ar/checkout", "/ar/account", "/ar/account/orders", "/ar/order-confirmation?number=5"):
            self.assertEqual(self.client.get(path).status_code, 200, path)


class SearchEngineTests(TestCase):
    def test_closed_until_launch(self):
        r = self.client.get("/robots.txt")
        self.assertEqual(r.content.decode(), "User-agent: *\nDisallow: /\n")
        self.assertEqual(r["Content-Type"], "text/plain; charset=utf-8")
        sitemap = self.client.get("/sitemap.xml").content.decode()
        self.assertNotIn("<url>", sitemap)
        # Even with a site address: indexing is a code decision, not a setting.
        with override_settings(KENT_SITE_URL="https://kentfinetouch.example"):
            self.assertIn("Disallow: /\n", self.client.get("/robots.txt").content.decode())

    def test_when_launch_is_approved(self):
        with override_settings(KENT_SITE_URL="https://kentfinetouch.example"), \
                mock.patch.dict(seo.POLICY, indexing=True):
            robots = self.client.get("/robots.txt").content.decode()
            sitemap = self.client.get("/sitemap.xml").content.decode()
        self.assertIn("Disallow: /ar/checkout$", robots)
        self.assertIn("Sitemap: https://kentfinetouch.example/sitemap.xml", robots)
        self.assertIn("<loc>https://kentfinetouch.example/ar/category/crystal</loc>", sitemap)

    def test_site_address_must_be_a_real_https_origin(self):
        for bad in ("http://kent.example", "https://localhost", "https://1.2.3.4", "https://kent.example/shop",
                    "https://kent.example:8443", "https://user@kent.example"):
            with override_settings(KENT_SITE_URL=bad), self.assertRaises(ValueError, msg=bad):
                seo.site_url()

    def test_json_ld_cannot_break_out_of_its_script(self):
        script = seo.json_ld_script({"name": "</script><script>alert(1)</script>&"})
        self.assertNotIn("</script><script>", script)
        self.assertIn("\\u003c/script\\u003e", script)

    def test_json_ld_leaves_out_unreviewed_attributes(self):
        # PRODUCT carries an imported Material; search engines never see it.
        with override_settings(KENT_SITE_URL="https://kentfinetouch.example"):
            value = seo.product_json_ld(seo.seo_product(PRODUCT))
        self.assertEqual(value["@type"], "Product")
        for key in ("material", "color", "offers"):
            self.assertNotIn(key, value)
