import json
import tempfile
from io import StringIO
from pathlib import Path

from django.core.management import call_command
from django.test import TestCase

from accounts.models import StaffProfile
from kent.testing import ApiCalls, role_user

from .api import products_queryset
from .models import AuditEntry, CollectionOrder, Product
from .records import save_record, to_record

PRODUCT = {
    "id": "prd_test_1",
    "handle": "طقم-اختبار",
    "title": {"ar": "طقم اختبار", "en": "Test set"},
    "description": {"ar": "<p>وصف</p>", "en": ""},
    "status": "Active",
    "category": "office-sets",
    "type": "Office Set",
    "images": [
        {"url": "https://cdn.shopify.com/a.jpg", "alt": "أمام", "position": 1},
        {"url": "https://cdn.shopify.com/b.jpg", "alt": "", "position": 2, "kind": "dimensions"},
    ],
    "variants": [
        {
            "id": "var_1",
            "options": [{"name": "اللون", "value": "بني"}],
            "sku": "KFT-1",
            "price": 16500,
            "inventory": -2,
            "tracker": "shopify",
            "policy": "deny",
            "image": "",
            "incomplete": False,
        }
    ],
    "attributes": {"Material": "Wood"},
    "tags": ["desk"],
    "translation": "review",
    "deletedAt": None,
    "customization": {
        "enabled": True,
        "name": True,
        "text": False,
        "logo": False,
        "instructions": False,
        "limit": 40,
        "charge": 150,
        "preparation": {"ar": "يومان", "en": "Two days"},
    },
    "officeSetCopy": {"descriptionAr": "نص محرر"},
    "source": {"status": "active", "importedAt": "2026-12-01T00:00:00.000Z", "rows": [{"Cost": "9000"}]},
}


class Api(ApiCalls, TestCase):
    """Calls as staff with `role` (ADMIN unless given; None: signed out)."""

    def call(self, method, path, body=None, role="ADMIN", **kwargs):
        return super().call(method, path, body, role=role, **kwargs)


def add_product(record=None, **changes):
    """Stores a whole product record directly (test setup: the admin save
    gives new products generated IDs)."""
    record = {**{k: v for k, v in (record or PRODUCT).items() if k != "source"}, **changes}
    return save_record(record, edited=True)


def form(record=None, **changes):
    """A product as the admin editor sends it to POST /api/admin/products."""
    record = record or PRODUCT
    keys = ("title", "description", "handle", "category", "status", "images", "variants", "customization",
            "attributes", "officeSetCopy")
    return {**{k: record[k] for k in keys if k in record}, **changes}


def stored(product_id):
    return to_record(products_queryset().get(pk=product_id), source="none")



class ImportTests(TestCase):
    def write(self, root, name, value):
        (Path(root) / name).write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

    def test_import_is_read_only_idempotent_and_round_trips(self):
        edited = {**PRODUCT, "id": "prd_test_2", "handle": "edited", "title": {"ar": "معدل", "en": ""},
                  "variants": [{**PRODUCT["variants"][0], "id": "var_2"}]}
        with tempfile.TemporaryDirectory() as root:
            self.write(root, "imported.json", {"products": [PRODUCT, {**edited, "title": {"ar": "قديم", "en": ""}}]})
            self.write(root, "editorial.json", {
                "overrides": {"prd_test_2": {k: v for k, v in edited.items() if k != "source"}},
                "audit": [{"actor": "local-preview:EDITOR", "role": "EDITOR", "timestamp": "2026-12-02T10:00:00.000Z",
                           "productId": "prd_test_2", "before": None, "after": edited}],
            })
            self.write(root, "collections.json", {
                "orders": {"office-sets": {"ids": ["prd_test_2", "prd_test_1"], "updatedAt": "2026-12-03T10:00:00.000Z", "updatedBy": "ADMIN"}},
                "audit": [],
            })
            before = {p.name: p.read_bytes() for p in Path(root).iterdir()}
            for _ in range(2):
                call_command("import_local_data", data_dir=root, stdout=StringIO())
            self.assertEqual(before, {p.name: p.read_bytes() for p in Path(root).iterdir()})

        self.assertEqual(Product.objects.count(), 2)
        self.assertEqual(AuditEntry.objects.count(), 1)  # not duplicated
        # Historical EDITOR entries are kept exactly as written.
        self.assertEqual(AuditEntry.objects.get().payload["role"], "EDITOR")
        self.assertEqual(CollectionOrder.objects.get().product_ids, ["prd_test_2", "prd_test_1"])
        # Later edits in the database are never overwritten by stale files.
        Product.objects.filter(pk="prd_test_2").update(title_ar="أحدث تعديل")
        CollectionOrder.objects.filter(key="office-sets").update(product_ids=["prd_test_1", "prd_test_2"])
        with tempfile.TemporaryDirectory() as root:
            self.write(root, "imported.json", {"products": [PRODUCT]})
            self.write(root, "editorial.json", {"overrides": {"prd_test_2": {k: v for k, v in edited.items() if k != "source"}}, "audit": []})
            self.write(root, "collections.json", {"orders": {"office-sets": {"ids": ["prd_test_2", "prd_test_1"], "updatedAt": "2026-12-03T10:00:00.000Z", "updatedBy": "ADMIN"}}, "audit": []})
            call_command("import_local_data", data_dir=root, stdout=StringIO())
            self.assertEqual(Product.objects.get(pk="prd_test_2").title_ar, "أحدث تعديل")
            self.assertEqual(CollectionOrder.objects.get().product_ids, ["prd_test_1", "prd_test_2"])
            call_command("import_local_data", data_dir=root, sync_overrides=True, stdout=StringIO())
            self.assertEqual(Product.objects.get(pk="prd_test_2").title_ar, "معدل")
        Product.objects.filter(pk="prd_test_2").update(title_ar="معدل")
        # The staff edit wins over the snapshot and keeps the Shopify provenance.
        second = Product.objects.get(pk="prd_test_2")
        self.assertEqual(second.title_ar, "معدل")
        self.assertTrue(second.edited)
        self.assertEqual(second.source["rows"], [{"Cost": "9000"}])

        record = to_record(products_queryset().get(pk="prd_test_1"), source="full")
        self.assertEqual(json.dumps(record, sort_keys=True), json.dumps(PRODUCT, sort_keys=True))


class AuthTests(Api):
    def test_sign_in_and_roles(self):
        self.assertEqual(self.call("get", "/api/health", role=None).status_code, 200)
        # Signed out: sign in first. Staff without the Products section: refused.
        self.assertEqual(self.call("get", "/api/admin/products", role=None).status_code, 401)
        self.assertEqual(self.call("get", "/api/admin/collections", role=None).status_code, 401)
        self.assertEqual(self.call("get", "/api/admin/products").status_code, 200)
        StaffProfile.objects.filter(user=role_user("ADMIN")).update(sections=["orders"])
        self.assertEqual(self.call("get", "/api/admin/products").status_code, 403)
        self.assertEqual(self.call("get", "/api/admin/collections").status_code, 403)
        self.assertEqual(self.call("post", "/api/admin/products", form()).status_code, 403)
        # The removed EDITOR role is never accepted: such an account is signed out.
        self.assertEqual(self.call("get", "/api/admin/products", role="EDITOR").status_code, 401)
        self.assertEqual(self.call("post", "/api/admin/products", form(), role="EDITOR").status_code, 403)
        # A shopper without a staff role cannot write.
        self.assertIn(self.call("post", "/api/admin/products", form(), role=None).status_code, (401, 403))
        self.assertFalse(Product.objects.exists())

    def test_private_source_rows_never_leave(self):
        call = self.call("post", "/api/admin/products", form(source=PRODUCT["source"]))
        self.assertEqual(call.status_code, 200, call.content)
        # Provenance is server-owned: a client cannot set it.
        self.assertFalse(Product.objects.get(pk=call.json()["id"]).source)
        add_product(PRODUCT, id="prd_imported", handle="imported",
                    variants=[{**PRODUCT["variants"][0], "id": "var_imported"}], source=PRODUCT["source"])
        Product.objects.filter(pk="prd_imported").update(source=PRODUCT["source"])
        listed = self.call("get", "/api/admin/products").json()["products"]
        self.assertEqual(len(listed), 2)
        for product in listed:
            self.assertNotIn("source", product)
        self.assertNotIn("9000", json.dumps(listed))


class ProductTests(Api):
    def create(self):
        response = self.call("post", "/api/admin/products", form())
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()["id"]

    def test_update_records_field_level_audit(self):
        product_id = self.create()
        changed = form(id=product_id, title={**PRODUCT["title"], "ar": "طقم جديد"},
                       variants=[{**PRODUCT["variants"][0], "price": 17000}])
        changed.pop("officeSetCopy")
        response = self.call("post", "/api/admin/products", changed)
        self.assertEqual(response.json(), {"ok": True, "id": product_id})
        entry = AuditEntry.objects.filter(entity="product").last().payload
        self.assertEqual(entry["version"], 2)
        self.assertEqual(entry["role"], "ADMIN")
        self.assertEqual(entry["actor"], "staff:test-admin")
        self.assertEqual(
            [c["field"] for c in entry["changes"]], ["title.ar", "variants[var_1].price"]
        )
        # A save without changes writes no audit entry.
        count = AuditEntry.objects.count()
        self.assertEqual(self.call("post", "/api/admin/products", changed).status_code, 200)
        self.assertEqual(AuditEntry.objects.count(), count)
        # Fields the form leaves out (office set copy) are kept.
        record = stored(product_id)
        self.assertEqual(record["officeSetCopy"], {"descriptionAr": "نص محرر"})
        self.assertEqual(record["variants"][0]["price"], 17000)

    def test_display_only_fields_are_never_stored(self):
        product_id = self.create()
        shown = self.call("get", "/api/admin/products").json()["products"][0]
        # The editor sends back what it was shown, display-only fields included.
        response = self.call("post", "/api/admin/products", {**shown, "officeSetCopy": {"descriptionAr": "نص"}})
        self.assertEqual(response.status_code, 200, response.content)
        record = stored(product_id)
        for key in ("previews", "origin", "officeSetFields", "source"):
            self.assertNotIn(key, record)

    def test_validation_and_conflicts(self):
        product_id = self.create()
        record = form(id=product_id)
        for bad in [
            {**record, "title": {"ar": "  ", "en": ""}},
            {**record, "status": "Draft"},
            {**record, "handle": "bad handle"},
            {**record, "images": [{"url": "http://insecure.example/a.jpg", "alt": "", "position": 1}]},
            {**record, "images": [record["images"][0], record["images"][0]]},
            {**record, "variants": [record["variants"][0], record["variants"][0]]},
            {**record, "variants": []},
        ]:
            self.assertEqual(self.call("post", "/api/admin/products", bad).status_code, 400, bad)
        # Same handle as another product, or a variant ID of another product.
        self.assertEqual(self.call("post", "/api/admin/products", form()).status_code, 409)
        other = self.call("post", "/api/admin/products", form(handle="other")).json()["id"]
        stolen = form(id=other, handle="other")
        self.assertEqual(self.call("post", "/api/admin/products", stolen).status_code, 409)
        self.assertEqual(self.call("post", "/api/admin/products", form(id="prd_missing")).status_code, 404)

    def test_soft_delete_keeps_the_record_and_blocks_edits(self):
        product_id = self.create()
        self.assertEqual(
            self.call("post", "/api/admin/products", {"id": product_id, "action": "delete"}).status_code, 200
        )
        product = Product.objects.get(pk=product_id)
        self.assertIsNotNone(product.deleted_at)
        self.assertFalse(product.is_public)
        self.assertEqual(self.call("get", "/api/storefront/catalog", role=None).json()["products"], [])
        self.assertEqual(self.call("get", "/api/admin/products").json()["products"], [])
        self.assertEqual(
            self.call("post", "/api/admin/products", form(id=product_id)).status_code, 409
        )
        delete = AuditEntry.objects.filter(entity="product", entity_id=product_id).last().payload
        self.assertEqual(delete["action"], "delete")


class CollectionTests(Api):
    path = "/api/admin/collections"

    def setUp(self):
        for n in (1, 2):
            Product.objects.create(id=f"p{n}", handle=f"p{n}", title_ar="x", status="Active", category="crystal")

    def save(self, ids, expected=None, collection="crystal", **kwargs):
        return self.call("post", self.path, {"collection": collection, "ids": ids, "expected": expected}, **kwargs)

    def test_reorder_with_membership_and_revision_checks(self):
        self.assertIn(self.save(["p1", "p2"], role=None).status_code, (401, 403))
        self.assertEqual(self.save(["p1"]).status_code, 409)
        self.assertEqual(self.save(["p1", "p1"]).status_code, 400)
        # The review category is not a storefront collection.
        self.assertEqual(self.save([], collection="review").status_code, 400)
        saved = self.save(["p2", "p1"])
        self.assertEqual(saved.status_code, 200)
        stamp = saved.json()["updatedAt"]
        # A stale editor is refused.
        self.assertEqual(self.save(["p1", "p2"]).status_code, 409)
        self.assertEqual(self.save(["p1", "p2"], stamp, role="SUPER_ADMIN").status_code, 200)
        order = CollectionOrder.objects.get(key="crystal")
        self.assertEqual(order.product_ids, ["p1", "p2"])
        self.assertEqual(order.updated_by, "SUPER_ADMIN")
        crystal = {c["key"]: c for c in self.call("get", self.path).json()["collections"]}["crystal"]
        self.assertEqual([i["id"] for i in crystal["items"]], ["p1", "p2"])
        self.assertEqual(crystal["saved"]["updatedBy"], "SUPER_ADMIN")
        self.assertEqual(AuditEntry.objects.filter(entity="collection").count(), 2)
