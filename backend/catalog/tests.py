import json
import tempfile
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.test import TestCase

from .models import AuditEntry, CollectionOrder, Product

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


class Api(TestCase):
    def call(self, method, path, body=None, role="ADMIN", token=None):
        headers = {"HTTP_AUTHORIZATION": f"Service {token or settings.KENT_SERVICE_TOKEN}"}
        if role:
            headers["HTTP_X_KENT_STAFF_ROLE"] = role
        if token == "":
            headers = {}
        return getattr(self.client, method)(
            path, data=json.dumps(body) if body is not None else None,
            content_type="application/json", **headers,
        )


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

        from .api import products_queryset
        from .records import to_record

        record = to_record(products_queryset().get(pk="prd_test_1"), source="full")
        self.assertEqual(json.dumps(record, sort_keys=True), json.dumps(PRODUCT, sort_keys=True))


class AuthTests(Api):
    def test_service_token_and_roles(self):
        self.assertEqual(self.call("get", "/api/v1/products", token="").status_code, 401)
        self.assertEqual(self.call("get", "/api/v1/products", token="x" * 64).status_code, 401)
        # The removed EDITOR role is never accepted.
        self.assertEqual(self.call("get", "/api/v1/products", role="EDITOR").status_code, 401)
        self.assertEqual(self.call("get", "/api/v1/products", role=None).status_code, 200)
        self.assertEqual(self.call("get", "/api/v1/health", token="").status_code, 200)
        # A storefront call without a staff role cannot write or read audit.
        record = {k: v for k, v in PRODUCT.items() if k != "source"}
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_1", {"action": "create", "product": record}, role=None).status_code,
            403,
        )
        self.assertEqual(self.call("get", "/api/v1/audit", role=None).status_code, 403)

    def test_private_source_rows_never_leave(self):
        call = self.call("put", "/api/v1/products/prd_test_1", {"action": "create", "product": PRODUCT})
        self.assertEqual(call.status_code, 200)
        listed = self.call("get", "/api/v1/products").json()["products"][0]
        # Provenance is server-owned: a client cannot set it.
        self.assertNotIn("source", listed)
        self.assertNotIn("9000", json.dumps(listed))


class ProductTests(Api):
    def create(self):
        record = {k: v for k, v in PRODUCT.items() if k != "source"}
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_1", {"action": "create", "product": record}).status_code, 200
        )
        return record

    def test_update_records_field_level_audit(self):
        record = self.create()
        changed = {**record, "title": {**record["title"], "ar": "طقم جديد"},
                   "variants": [{**record["variants"][0], "price": 17000}]}
        response = self.call("put", "/api/v1/products/prd_test_1", {"action": "update", "product": changed})
        self.assertEqual(response.json(), {"ok": True, "changes": 2})
        entry = AuditEntry.objects.filter(entity="product").last().payload
        self.assertEqual(entry["version"], 2)
        self.assertEqual(entry["role"], "ADMIN")
        self.assertEqual(
            [c["field"] for c in entry["changes"]], ["title.ar", "variants[var_1].price"]
        )
        # A save without changes writes no audit entry.
        count = AuditEntry.objects.count()
        self.call("put", "/api/v1/products/prd_test_1", {"action": "update", "product": changed})
        self.assertEqual(AuditEntry.objects.count(), count)
        # Fields the backend does not model (office set copy) are kept.
        stored = self.call("get", "/api/v1/products/prd_test_1").json()["product"]
        self.assertEqual(stored["officeSetCopy"], {"descriptionAr": "نص محرر"})
        self.assertEqual(stored["variants"][0]["price"], 17000)

    def test_validation_and_conflicts(self):
        record = self.create()
        for bad in [
            {**record, "title": {"ar": "  ", "en": ""}},
            {**record, "status": "Draft"},
            {**record, "handle": "bad handle"},
            {**record, "images": [{"url": "http://insecure.example/a.jpg", "alt": "", "position": 1}]},
            {**record, "images": [record["images"][0], record["images"][0]]},
            {**record, "variants": [record["variants"][0], record["variants"][0]]},
            {**record, "variants": []},
        ]:
            self.assertEqual(
                self.call("put", "/api/v1/products/prd_test_1", {"action": "update", "product": bad}).status_code,
                400,
                bad,
            )
        # Same handle as another product, or a variant ID of another product.
        other = {**record, "id": "prd_test_9", "variants": [{**record["variants"][0], "id": "var_9"}]}
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_9", {"action": "create", "product": other}).status_code, 409
        )
        stolen = {**record, "id": "prd_test_9", "handle": "other"}
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_9", {"action": "create", "product": stolen}).status_code, 409
        )

    def test_soft_delete_keeps_the_record_and_blocks_edits(self):
        record = self.create()
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_1", {"action": "delete", "product": {"id": "prd_test_1"}}).status_code,
            200,
        )
        product = Product.objects.get(pk="prd_test_1")
        self.assertIsNotNone(product.deleted_at)
        self.assertFalse(product.is_public)
        public = self.call("get", "/api/v1/products?visible=public", role=None).json()["products"]
        self.assertEqual(public, [])
        self.assertEqual(
            self.call("put", "/api/v1/products/prd_test_1", {"action": "update", "product": record}).status_code, 409
        )


class CollectionTests(Api):
    def setUp(self):
        for n in (1, 2):
            Product.objects.create(id=f"p{n}", handle=f"p{n}", title_ar="x", status="Active", category="crystal")

    def test_reorder_with_membership_and_revision_checks(self):
        path = "/api/v1/collections/crystal"
        self.assertEqual(self.call("put", path, {"ids": ["p1", "p2"], "expected": None}, role=None).status_code, 403)
        self.assertEqual(self.call("put", path, {"ids": ["p1"], "expected": None}).status_code, 409)
        self.assertEqual(self.call("put", path, {"ids": ["p1", "p1"], "expected": None}).status_code, 400)
        self.assertEqual(self.call("put", "/api/v1/collections/review", {"ids": [], "expected": None}).status_code, 404)
        saved = self.call("put", path, {"ids": ["p2", "p1"], "expected": None})
        self.assertEqual(saved.status_code, 200)
        stamp = saved.json()["updatedAt"]
        # A stale editor is refused.
        self.assertEqual(self.call("put", path, {"ids": ["p1", "p2"], "expected": None}).status_code, 409)
        self.assertEqual(self.call("put", path, {"ids": ["p1", "p2"], "expected": stamp}, role="SUPER_ADMIN").status_code, 200)
        orders = self.call("get", "/api/v1/collections").json()["orders"]
        self.assertEqual(orders["crystal"]["ids"], ["p1", "p2"])
        self.assertEqual(orders["crystal"]["updatedBy"], "SUPER_ADMIN")
        self.assertEqual(AuditEntry.objects.filter(entity="collection").count(), 2)
