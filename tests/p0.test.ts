import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseCatalog } from "../migration/shopify/parser";
import {
  adminProduct,
  defaultCustomization,
  type Product,
} from "../frontend/src/lib/model";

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

// Status, delete-request and audit-diff rules moved to Django: backend/catalog/test_rules.py.
