"""Storefront and admin catalog endpoints that the React interface calls
directly (documentation/REACT_MIGRATION.md, phase 3)."""

import gzip
import hashlib
from datetime import timedelta

from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext

from accounts.test_browser import Browser
from files.storage import storage_for

from . import staff_catalog, storefront
from .models import Product, Variant
from .tests import PRODUCT, Api, add_product, form


def product(**changes):
    record = {k: v for k, v in PRODUCT.items() if k != "source"}
    return {**record, **changes}


class StorefrontTests(Api):
    def setUp(self):
        add_product(product())
        add_product(product(id="prd_hidden", handle="مخفي", status="Hidden",
                            variants=[{**PRODUCT["variants"][0], "id": "var_hidden"}]))

    def test_anyone_can_read_visible_products_only(self):
        catalog = self.client.get("/api/storefront/catalog").json()
        self.assertEqual([c["id"] for c in catalog["products"]], ["prd_test_1"])
        # Cards carry no import source or costs.
        self.assertNotIn("source", catalog["products"][0])

        cards = self.client.get("/api/catalog/items?ids=prd_test_1,prd_hidden").json()
        self.assertEqual([c["id"] for c in cards["products"]], ["prd_test_1"])

        page = self.client.get("/api/storefront/products/" + PRODUCT["handle"])
        self.assertEqual(page.status_code, 200)
        self.assertIn("office", page.json())
        self.assertEqual(self.client.get("/api/storefront/products/مخفي").status_code, 404)
        self.assertEqual(self.client.get("/api/storefront/home").status_code, 200)

    def test_catalog_follows_saved_changes(self):
        self.client.get("/api/storefront/catalog")
        saved = self.call("post", "/api/admin/products", form(id="prd_test_1", status="Hidden"))
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(self.client.get("/api/storefront/catalog").json()["products"], [])


class RawSourceTests(Api):
    """The raw Shopify rows (several MB) stay in the database when products
    are listed; loading them made the first page after a restart very slow."""

    def setUp(self):
        for n in range(3):
            add_product(product(id=f"prd_{n}", handle=f"منتج-{n}",
                                variants=[{**PRODUCT["variants"][0], "id": f"var_{n}"}]))
        Product.objects.update(source={"status": "active", "importedAt": "2026-12-05", "rows": ["RAW"]})
        storefront._cache["stamp"] = staff_catalog._cache["stamp"] = None

    def load(self, fn):
        with CaptureQueriesContext(connection) as queries:
            result = fn()
        whole_column = ', "catalog_product"."source",'
        for q in queries.captured_queries:
            self.assertNotIn(whole_column, q["sql"])
            self.assertNotIn(', "catalog_product"."source" FROM', q["sql"])
        # One query each for the stamp, products, variants and images: none
        # per product.
        self.assertLessEqual(len(queries), 4)
        return result

    def test_listing_never_loads_the_raw_rows(self):
        self.assertEqual(len(self.load(storefront.public_products)), 3)
        records = self.load(staff_catalog.all_records)
        self.assertEqual([r["source"] for r in records], [{"status": "active", "importedAt": "2026-12-05"}] * 3)


    def test_products_are_read_again_only_after_a_change(self):
        def stock():
            products = self.call("get", "/api/admin/products", role="ADMIN").json()["products"]
            return {x["id"]: x["variants"][0]["inventory"] for x in products}

        before = stock()
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(stock(), before)
        self.assertFalse([q for q in queries.captured_queries if 'FROM "catalog_variant"' in q["sql"]])
        # An order takes stock. Its time can be older than another product's.
        Product.objects.filter(pk="prd_0").update(updated_at=Product.objects.get(pk="prd_0").created_at)
        self.assertEqual(stock(), before)
        Variant.objects.filter(pk="var_0").update(inventory=1)
        Product.objects.filter(pk="prd_0").update(updated_at=Product.objects.get(pk="prd_0").created_at - timedelta(days=1))
        self.assertEqual(stock(), {**before, "prd_0": 1})

    def test_large_lists_are_compressed(self):
        Product.objects.update(description_ar="وصف " * 500)
        storefront._cache["stamp"] = staff_catalog._cache["stamp"] = None
        for path in ("/api/admin/products", "/api/storefront/catalog"):
            plain = self.call("get", path, role="ADMIN")
            small = self.call("get", path, role="ADMIN", **{"Accept-Encoding": "gzip"})
            self.assertEqual(small["Content-Encoding"], "gzip", path)
            self.assertIn("Accept-Encoding", small["Vary"])
            self.assertEqual(gzip.decompress(small.content), plain.content)


class AdminCatalogTests(Api):
    def call(self, method, path, body=None, role="SUPER_ADMIN", **kwargs):
        return super().call(method, path, body, role=role, **kwargs)

    def save(self, body, **kw):
        return self.call("post", "/api/admin/products", body, **kw)

    def new_product(self, **changes):
        body = {k: product()[k] for k in ("title", "description", "handle", "category", "images", "variants",
                                            "customization", "attributes")}
        return {**body, **changes}

    def test_staff_only(self):
        self.assertEqual(self.call("get", "/api/admin/products", role=None).status_code, 401)
        self.assertEqual(self.call("get", "/api/admin/collections", role=None).status_code, 401)
        self.assertIn(self.save(self.new_product(), role=None).status_code, (401, 403))
        self.assertFalse(Product.objects.exists())

    def test_create_cleans_html_and_renames_taken_variants(self):
        r = self.save(self.new_product(description={"ar": '<p onclick="x()">وصف<script>alert(1)</script></p>', "en": ""}))
        self.assertEqual(r.status_code, 200, r.content)
        first = r.json()["id"]
        self.assertTrue(first.startswith("local_"))
        stored = Product.objects.get(pk=first)
        self.assertEqual(stored.description_ar, "<p>وصف</p>")
        # Same handle again: refused. A copy with a new handle gets fresh variant IDs.
        self.assertEqual(self.save(self.new_product()).status_code, 409)
        copy = self.save(self.new_product(handle="نسخة")).json()["id"]
        ids = list(Product.objects.get(pk=copy).variants.values_list("id", flat=True))
        self.assertTrue(ids[0].startswith("local_"))

        listed = self.call("get", "/api/admin/products").json()["products"]
        self.assertEqual({p["id"] for p in listed}, {first, copy})
        self.assertEqual(self.call("get", "/api/admin/collections").status_code, 200)

        # Delete accepts only the ID and the action.
        self.assertEqual(self.save({"id": copy, "action": "delete", "title": "x"}).status_code, 400)
        self.assertEqual(self.save({"id": copy, "action": "delete"}).status_code, 200)
        self.assertEqual(self.save({"id": copy, "title": {"ar": "x"}}).status_code, 409)

    def test_bad_input_is_refused(self):
        self.assertEqual(self.save(self.new_product(title={"ar": " "})).status_code, 400)
        self.assertEqual(self.save(self.new_product(images=[{"url": "javascript:alert(1)", "alt": "", "position": 1}])).status_code, 400)
        # Missing image fields are refused, not a server error.
        self.assertEqual(self.save(self.new_product(images=[{"url": "https://cdn.shopify.com/c.jpg"}])).status_code, 400)
        self.assertEqual(self.save(self.new_product(handle="a b")).status_code, 400)
        missing = "/uploads/" + "a" * 64 + ".jpg"
        self.assertEqual(self.save(self.new_product(images=[{"url": missing, "alt": "", "position": 1}])).status_code, 400)
        self.assertEqual(self.save(self.new_product(), origin="https://evil.example").status_code, 403)
        self.assertFalse(Product.objects.exists())

    def test_saving_keeps_stock_sold_meanwhile_and_refuses_a_stale_editor(self):
        pid = self.save(self.new_product()).json()["id"]
        opened = next(p for p in self.call("get", "/api/admin/products").json()["products"] if p["id"] == pid)
        variant = opened["variants"][0]
        start = variant["inventory"]
        self.assertEqual(variant["stockBase"], start)
        # Two units sell while the editor is open; the editor adds five.
        Variant.objects.filter(pk=variant["id"]).update(inventory=start - 2)
        edited = {**opened, "title": {"ar": "اسم جديد", "en": ""},
                  "variants": [{**variant, "inventory": start + 5}]}
        r = self.save(edited)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Variant.objects.get(pk=variant["id"]).inventory, start + 3)
        # The same editor saving again holds an old version: refused, nothing changed.
        r = self.save({**edited, "title": {"ar": "اسم آخر", "en": ""}})
        self.assertEqual((r.status_code, r.json().get("code")), (409, "stale"))
        self.assertEqual(Product.objects.get(pk=pid).title_ar, "اسم جديد")

    def test_replaced_upload_is_released(self):
        storage = storage_for("uploads")
        names = []
        for data in (b"one", b"two"):
            name = hashlib.sha256(data).hexdigest() + ".jpg"
            storage.put(name, data, "image/jpeg")
            names.append(name)
        with self.captureOnCommitCallbacks(execute=True):
            created = self.save(self.new_product(images=[{"url": f"/uploads/{names[0]}", "alt": "", "position": 1}]))
        self.assertEqual(created.status_code, 200, created.content)
        self.assertTrue(storage.exists(names[0]))
        with self.captureOnCommitCallbacks(execute=True):
            r = self.save({**self.new_product(images=[{"url": f"/uploads/{names[1]}", "alt": "", "position": 1}]), "id": created.json()["id"]})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(storage.exists(names[0]))
        self.assertTrue(storage.exists(names[1]))


@override_settings(KENT_EMAIL_CODES=False, KENT_EXTRA_EMAIL_DOMAINS=("example.com",))
class OrderItemTests(Browser):
    def setUp(self):
        add_product(product(variants=[{**PRODUCT["variants"][0], "inventory": 4}]))

    def test_signed_in_customers_only(self):
        self.assertEqual(self.client.get("/api/account/orders/items").status_code, 401)
        r = self.send("post", "/api/account/register", {
            "email": "mona@example.com", "password": "Kent-Strong-Pass-2026", "firstName": "منى", "lastName": "علي",
        })
        self.assertIn("kent-customer", r.cookies, r.content)
        items = self.client.get("/api/account/orders/items").json()
        self.assertEqual(([i["id"] for i in items["products"]], items["nextOffset"]), (["prd_test_1"], None))
        self.assertEqual(self.client.get("/api/account/orders/items?offset=-1").status_code, 400)
        self.assertEqual(self.client.get("/api/account/orders/items?q=غير-موجود").json()["products"], [])
        detail = self.client.get("/api/account/orders/items/detail?handle=" + PRODUCT["handle"])
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(self.client.get("/api/account/orders/items/detail?handle=x").status_code, 404)
