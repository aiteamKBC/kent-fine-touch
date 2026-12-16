"""Product rules: input checks, status defaults, delete requests and the
field-level audit diff, in catalog/staff_catalog.py (check_input, save) and catalog/records.py
(diff_records)."""

import copy
import json

from django.test import SimpleTestCase

from kent.testing import ApiTestCase

from . import presentation as p
from .models import AuditEntry, Product
from .records import diff_records
from .staff_catalog import check_input
from .tests import PRODUCT


def form(**values):
    """The product editor's form, as the React admin sends it."""
    record = {k: copy.deepcopy(v) for k, v in PRODUCT.items()
              if k not in ("id", "source", "status", "tags", "translation", "deletedAt", "type")}
    record["variants"][0]["inventory"] = -2
    return {**record, **values}


class InputRules(SimpleTestCase):
    def test_status_is_optional_and_only_active_or_hidden(self):
        # TS p0: "status: new products default to Active ..." (the zod part)
        self.assertNotIn("status", check_input(form()))
        self.assertEqual(check_input(form(status="Hidden"))["status"], "Hidden")
        self.assertIsNone(check_input(form(status="Draft")))

    def test_negative_source_stock_stays_valid(self):
        # TS catalog: "new product status defaults to Active and negative source stock remains valid"
        value = check_input(form())
        self.assertEqual(value["variants"][0]["inventory"], -2)


class SaveRules(ApiTestCase):
    def save(self, body):
        return self.call("post", "/api/admin/products", body, role="ADMIN")

    def status(self, pid):
        return Product.objects.get(pk=pid).status

    def test_status_defaults_and_keeps_the_stored_value(self):
        # TS p0 resolveStatus: new → Active; update without status keeps the stored value;
        # an explicit status wins.
        r = self.save(form())
        self.assertEqual(r.status_code, 200, r.content)
        pid = r.json()["id"]
        self.assertEqual(self.status(pid), "Active")
        self.assertEqual(self.save({**form(), "id": pid, "status": "Hidden"}).status_code, 200)
        self.assertEqual(self.save({**form(), "id": pid}).status_code, 200)
        self.assertEqual(self.status(pid), "Hidden")
        self.assertEqual(self.save({**form(), "id": pid, "status": "Active"}).status_code, 200)
        self.assertEqual(self.status(pid), "Active")
        hidden = self.save(form(handle="hidden-new", status="Hidden"))
        self.assertEqual(self.status(hidden.json()["id"]), "Hidden")
        self.assertEqual(self.save(form(handle="draft-new", status="Draft")).status_code, 400)

    def test_delete_requests_carry_exactly_an_id_and_the_action(self):
        # TS p0: "delete requests must contain exactly a product ID and the delete action"
        pid = self.save(form()).json()["id"]
        for bad in (
            {"action": "delete"},
            {"id": "", "action": "delete"},
            {"id": 7, "action": "delete"},
            {"id": pid, "action": "purge"},
            {"id": pid, "action": "delete", "status": "Active"},
        ):
            self.assertEqual(self.save(bad).status_code, 400, bad)
            self.assertIsNone(Product.objects.get(pk=pid).deleted_at, bad)
        self.assertEqual(self.save({"id": pid, "action": "delete"}).status_code, 200)
        self.assertIsNotNone(Product.objects.get(pk=pid).deleted_at)


class AuditDiffRules(SimpleTestCase):
    def test_only_changed_fields_never_source_rows(self):
        # TS p0: "audit diff records only changed fields, never raw source rows"
        before = copy.deepcopy(PRODUCT)
        after = copy.deepcopy(before)
        after["title"]["en"] = "Desk set"
        after["variants"][0]["price"] = 17000
        after["source"]["rows"] = [{"Cost": "99"}]
        self.assertEqual(diff_records(before, after), [
            {"field": "title.en", "before": "Test set", "after": "Desk set"},
            {"field": "variants[var_1].price", "before": 16500, "after": 17000},
        ])
        self.assertEqual(diff_records(before, copy.deepcopy(before)), [])

        added = copy.deepcopy(before)
        added["variants"].append({**before["variants"][0], "id": "var_2"})
        self.assertEqual([c["field"] for c in diff_records(before, added)], ["variants[var_2]"])
        removed = {**added, "variants": [added["variants"][1]]}
        self.assertEqual([c["field"] for c in diff_records(added, removed)], ["variants[var_1]"])

        deleted = {**before, "deletedAt": "now"}
        self.assertEqual(diff_records(before, deleted), [{"field": "deletedAt", "before": None, "after": "now"}])

        created = diff_records(None, before)
        self.assertNotIn("9000", json.dumps(created, ensure_ascii=False))
        self.assertTrue(any(c["field"] == "status" for c in created))


class AuditEntryRules(ApiTestCase):
    save = SaveRules.save

    def test_delete_entry_names_only_the_deletion(self):
        # TS p0 auditEntry(before, deleted, "ADMIN", "delete"): version 2, the role, one change.
        pid = self.save(form()).json()["id"]
        self.save({"id": pid, "action": "delete"})
        entry = AuditEntry.objects.filter(entity="product", entity_id=pid, action="delete").get().payload
        self.assertEqual((entry["version"], entry["role"], entry["productId"], entry["action"]),
                         (2, "ADMIN", pid, "delete"))
        self.assertEqual([c["field"] for c in entry["changes"]], ["deletedAt"])
        self.assertIsNone(entry["changes"][0]["before"])


class PublicAllowlistRules(SimpleTestCase):
    def test_public_projection_strips_private_fields(self):
        # TS catalog: "public allowlist strips source rows, private costs, original status and SKU"
        dto = p.public_product(copy.deepcopy(PRODUCT))
        encoded = json.dumps(dto, ensure_ascii=False)
        for key in ("source", "tags", "deletedAt", "status"):
            self.assertNotIn(key, dto)
        self.assertNotIn("9000", encoded)
        self.assertEqual(dto["variants"][0]["sku"], "")
        # Pending English is never published.
        self.assertEqual(dto["title"], {"ar": PRODUCT["title"]["ar"], "en": ""})
