import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseCatalog } from "../migration/shopify/parser";
import {
  adminProduct,
  defaultCustomization,
  type Product,
} from "../frontend/src/lib/model";
import { auditEntry, diffProducts } from "../frontend/src/lib/audit";
import {
  deleteInput,
  productInput,
  resolveStatus,
} from "../frontend/src/lib/validation";

const product = (): Product => ({
  id: "p1",
  handle: "sample",
  title: { ar: "طقم", en: "" },
  description: { ar: "<p>وصف</p>", en: "" },
  status: "Hidden",
  category: "office-sets",
  type: "Desk Set",
  images: [{ url: "https://cdn.shopify.com/a.jpg", alt: "", position: 1 }],
  variants: [
    {
      id: "v1",
      options: [],
      sku: "SKU-1",
      price: 100,
      inventory: 3,
      tracker: "shopify",
      policy: "deny",
      image: "",
      incomplete: false,
    },
  ],
  attributes: { Color: "brown" },
  tags: [],
  translation: "missing",
  deletedAt: null,
  customization: defaultCustomization(),
  source: {
    status: "draft",
    importedAt: "2026-12-05T00:00:00.000Z",
    rows: [{ Handle: "sample", "Cost per item": "40" }],
  },
});

test("status: new products default to Active; updates without status keep the stored value", () => {
  assert.equal(resolveStatus(undefined, undefined), "Active");
  assert.equal(resolveStatus("Hidden", undefined), "Hidden");
  assert.equal(resolveStatus(undefined, { status: "Hidden" }), "Hidden");
  assert.equal(resolveStatus(undefined, { status: "Active" }), "Active");
  assert.equal(resolveStatus("Active", { status: "Hidden" }), "Active");
  const { status: _s, source: _r, ...withoutStatus } = product();
  assert.equal(productInput.parse(withoutStatus).status, undefined);
  assert.equal(
    productInput.safeParse({ ...withoutStatus, status: "Draft" }).success,
    false,
  );
});

test("delete requests must contain exactly a product ID and the delete action", () => {
  assert.ok(deleteInput.safeParse({ id: "p1", action: "delete" }).success);
  for (const bad of [
    { action: "delete" },
    { id: "", action: "delete" },
    { id: 7, action: "delete" },
    { id: "p1", action: "purge" },
    { id: "p1", action: "delete", status: "Active" },
  ])
    assert.equal(
      deleteInput.safeParse(bad).success,
      false,
      JSON.stringify(bad),
    );
});

test("admin DTO excludes raw Shopify rows and internal costs but keeps provenance", async () => {
  const dto = adminProduct(product());
  const encoded = JSON.stringify(dto);
  assert.equal("source" in dto, false);
  assert.ok(!encoded.includes("Cost per item"));
  assert.deepEqual(dto.origin, {
    system: "shopify",
    status: "draft",
    importedAt: "2026-12-05T00:00:00.000Z",
  });
  assert.equal(dto.variants[0].sku, "SKU-1");
  // Every product in the supplied export maps to a DTO free of raw columns.
  const { products } = parseCatalog(
    await readFile("migration/shopify/products_export_1.csv", "utf8"),
  );
  const all = JSON.stringify(products.map(adminProduct));
  for (const column of [
    "Cost per item",
    "Variant Compare At Price",
    "Variant Grams",
  ])
    assert.ok(!all.includes(column), column);
});

test("audit diff records only changed fields, never raw source rows", () => {
  const before = product();
  const after: Product = {
    ...before,
    title: { ...before.title, en: "Desk set" },
    variants: [{ ...before.variants[0], price: 150 }],
    source: { ...before.source!, rows: [{ "Cost per item": "99" }] },
  };
  assert.deepEqual(diffProducts(before, after), [
    { field: "title.en", before: "", after: "Desk set" },
    { field: "variants[v1].price", before: 100, after: 150 },
  ]);
  assert.deepEqual(diffProducts(before, structuredClone(before)), []);
  const added = {
    ...before,
    variants: [...before.variants, { ...before.variants[0], id: "v2" }],
  };
  assert.deepEqual(
    diffProducts(before, added).map((c) => c.field),
    ["variants[v2]"],
  );
  const removed = { ...added, variants: [added.variants[1]] };
  assert.deepEqual(
    diffProducts(added, removed).map((c) => c.field),
    ["variants[v1]"],
  );
  const deleted = auditEntry(
    before,
    { ...before, deletedAt: "now" },
    "ADMIN",
    "delete",
    "t",
  );
  assert.deepEqual(deleted, {
    version: 2,
    actor: "local-preview:ADMIN",
    role: "ADMIN",
    timestamp: "t",
    productId: "p1",
    action: "delete",
    changes: [{ field: "deletedAt", before: null, after: "now" }],
  });
  const created = auditEntry(null, before, "ADMIN", "create");
  assert.ok(!JSON.stringify(created).includes("Cost per item"));
  assert.ok(created.changes.some((c) => c.field === "status"));
});
