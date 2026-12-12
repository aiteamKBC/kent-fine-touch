import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  parseCatalog,
  cleanHtml,
  normalizeType,
} from "../migration/shopify/parser";
import {
  available,
  isPublic,
  publicProduct,
  defaultCustomization,
  type Product,
} from "../frontend/src/lib/model";
import { can } from "../frontend/src/lib/permissions";
import { productInput, resolveStatus } from "../frontend/src/lib/validation";
test("supplied export reconciles, remains UTF-8 and has stable rerun identities", async () => {
  const csv = await readFile("migration/shopify/products_export_1.csv", "utf8");
  const a = parseCatalog(csv);
  const b = parseCatalog(csv);
  assert.equal(a.report.rows, 1334);
  assert.equal(a.report.products, 213);
  assert.equal(a.report.variants, 250);
  assert.equal(a.report.active, 47);
  assert.equal(a.report.hidden, 166);
  assert.equal(a.report.distinctImageSrc, 1314);
  assert.equal(new Set(a.products.map((p) => p.id)).size, 213);
  assert.deepEqual(
    a.products.map((p) => [p.id, p.variants.map((v) => v.id)]),
    b.products.map((p) => [p.id, p.variants.map((v) => v.id)]),
  );
  assert.ok(a.products[0].title.ar.includes("طقم"));
  assert.equal(
    a.products.filter(
      (p) => p.source?.status !== "active" && p.status === "Active",
    ).length,
    0,
  );
  assert.ok(a.products.some((p) => p.variants.some((v) => v.inventory < 0)));
  assert.ok(a.report.extractedImages > a.report.distinctImageSrc);
});
test("quoted multiline CSV creates one product, two variants, three images; preserves raw source", () => {
  const fixture =
    "Handle,Title,Body (HTML),Status,Type,Option1 Name,Option1 Value,Variant Price,Variant Inventory Qty,Variant Inventory Tracker,Image Src,Image Position\n" +
    'sample,طقم,"<p>hello\nworld</p><img src=""https://example.com/embedded.jpg"">",active,Desk Set,Color,Brown,100,-2,,https://example.com/a.jpg,1\n' +
    "sample,,,,,,Black,0,0,shopify,https://example.com/b.jpg,2\n" +
    "sample,,,,,,,,,,https://example.com/b.jpg,2\n";
  const { products, report } = parseCatalog(fixture);
  assert.equal(products.length, 1);
  assert.equal(products[0].variants.length, 2);
  assert.equal(products[0].images.length, 3);
  assert.equal(report.imageOnlyRows, 1);
  assert.equal(products[0].variants[0].inventory, -2);
  assert.ok(available(products[0].variants[0]));
  assert.ok(!available(products[0].variants[1]));
  assert.ok(products[0].source?.rows[0]["Body (HTML)"].includes("\n"));
});
test("sanitizer removes executable HTML and images; equivalent types normalize; uncertain types stay for review", () => {
  const html = cleanHtml(
    '<script>alert(1)</script><p onclick="bad()">حقيقي</p><img src=x onerror=bad()><iframe src=x></iframe>',
  );
  assert.equal(html, "<p>حقيقي</p>");
  assert.equal(normalizeType("Desk Set"), normalizeType("deskset"));
  assert.equal(normalizeType("unknown"), "review");
});
test("visibility, stock and pricing remain independent", () => {
  const v = {
    id: "v",
    price: 100,
    inventory: 0,
    tracker: "shopify",
    policy: "deny",
    options: [],
    sku: "",
    image: "",
    incomplete: false,
  };
  assert.equal(available(v), false);
  assert.equal(available({ ...v, inventory: -2, tracker: "" }), true);
  assert.equal(available({ ...v, inventory: -2, policy: "continue" }), true);
  assert.equal(available({ ...v, price: 0, policy: "continue" }), false);
  assert.equal(available({ ...v, incomplete: true, inventory: 4 }), false);
  assert.equal(
    isPublic({ status: "Active", deletedAt: null } as Product),
    true,
  );
  assert.equal(
    isPublic({ status: "Hidden", deletedAt: null } as Product),
    false,
  );
  assert.equal(
    isPublic({ status: "Active", deletedAt: "now" } as Product),
    false,
  );
});
test("public allowlist strips source rows, private costs, original status and SKU", async () => {
  const { products } = parseCatalog(
    await readFile("migration/shopify/products_export_1.csv", "utf8"),
  );
  const dto = publicProduct(products[0]);
  const encoded = JSON.stringify(dto);
  assert.equal("source" in dto, false);
  assert.equal("tags" in dto, false);
  assert.equal("deletedAt" in dto, false);
  assert.ok(!encoded.includes("Cost per item"));
  assert.equal(dto.variants[0].sku, "");
});
test("Admin roles keep scoped permissions; the removed Editor role has no access", () => {
  for (const role of ["SUPER_ADMIN", "ADMIN"] as const)
    for (const p of ["products:read", "products:write", "content:write"])
      assert.ok(can(role, p));
  for (const p of ["products:read", "products:write", "content:write"])
    assert.equal(can("EDITOR" as never, p), false);
  assert.equal(can("ADMIN", "technical:write"), false);
  assert.equal(can("ADMIN", "staff:write"), false);
  // Staff management is Super Admin only; Admins have no staff permission.
  assert.equal(can("ADMIN", "staff:limited"), false);
  assert.ok(can("SUPER_ADMIN", "technical:write"));
  assert.equal(can(null, "products:read"), false);
});
test("new product status defaults to Active and negative source stock remains valid", () => {
  const p = productInput.parse({
    title: { ar: "منتج جديد", en: "" },
    description: { ar: "", en: "" },
    handle: "test-product",
    category: "accessories",
    images: [],
    attributes: {},
    variants: [
      {
        id: "v",
        sku: "",
        options: [],
        price: 100,
        inventory: -2,
        tracker: "",
        policy: "deny",
        image: "",
        incomplete: false,
      },
    ],
    customization: defaultCustomization(),
  });
  assert.equal(p.status, undefined);
  assert.equal(resolveStatus(p.status, undefined), "Active");
  assert.equal(p.variants[0].inventory, -2);
});
