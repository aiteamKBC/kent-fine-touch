import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AdminProduct } from "../frontend/src/lib/model";
import { base, dataDir, runtimeDir } from "./support/isolated";
import { auditEntries, manage } from "./support/backend";
import { safeRemove } from "./support/safe-fs";

const headers = { Origin: base };
async function admin(request: APIRequestContext) {
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
}
async function catalog(request: APIRequestContext): Promise<AdminProduct[]> {
  return (await (await request.get(`${base}/api/admin/products`)).json())
    .products;
}
const save = (request: APIRequestContext, data: unknown) =>
  request.post(`${base}/api/admin/products`, { headers, data });

test("admin responses use DTOs without raw Shopify rows or internal costs", async ({
  request,
}) => {
  await admin(request);
  const response = await request.get(`${base}/api/admin/products`);
  const body = await response.text();
  expect(body).not.toContain("Cost per item");
  expect(body).not.toContain("Variant Compare At Price");
  expect(body).not.toContain('"rows"');
  const products: AdminProduct[] = JSON.parse(body).products;
  expect(products.some((p) => p.status === "Hidden")).toBeTruthy();
  expect(products.every((p) => !("source" in p))).toBeTruthy();
  expect(products.find((p) => p.origin)?.origin?.system).toBe("shopify");
  const page = await (await request.get(`${base}/kent_admin`)).text();
  expect(page).not.toContain("Cost per item");
  expect(page.length).toBeLessThan(3_000_000);
});

test("updating a Hidden product without a status keeps it Hidden; new products default to Active", async ({
  request,
}) => {
  await admin(request);
  const products = await catalog(request);
  const template = products.find((p) => p.status === "Active")!;
  const handle = `qa-p0-status-${Date.now()}`;
  const created = await save(request, {
    ...template,
    id: undefined,
    status: undefined,
    origin: undefined,
    handle,
    title: { ar: "منتج تحقق الحالة", en: "" },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  try {
    let product = (await catalog(request)).find((p) => p.id === id)!;
    expect(product.status).toBe("Active");
    expect(
      (await save(request, { ...product, status: "Hidden" })).ok(),
    ).toBeTruthy();
    product = (await catalog(request)).find((p) => p.id === id)!;
    const { status: _omitted, ...withoutStatus } = product;
    expect(
      (
        await save(request, {
          ...withoutStatus,
          title: { ...product.title, en: "Edited without status" },
        })
      ).ok(),
    ).toBeTruthy();
    product = (await catalog(request)).find((p) => p.id === id)!;
    expect(product.status).toBe("Hidden");
    expect(product.title.en).toBe("Edited without status");
    expect((await request.get(`${base}/ar/product/${handle}`)).status()).toBe(
      404,
    );
  } finally {
    await save(request, { id, action: "delete" });
  }
});

test("malformed deletes are rejected and soft-deleted products cannot be modified", async ({
  request,
}) => {
  await admin(request);
  const template = (await catalog(request))[0];
  const draft = {
    ...template,
    id: undefined,
    origin: undefined,
    handle: `qa-p0-delete-${Date.now()}`,
  };
  // A delete without an ID must not create a product.
  const before = (await catalog(request)).length;
  expect((await save(request, { ...draft, action: "delete" })).status()).toBe(
    400,
  );
  expect((await catalog(request)).length).toBe(before);
  expect((await save(request, { action: "delete" })).status()).toBe(400);
  expect((await save(request, { id: "", action: "delete" })).status()).toBe(
    400,
  );
  expect((await save(request, { id: 42, action: "delete" })).status()).toBe(
    400,
  );
  expect((await save(request, { ...draft, action: "purge" })).status()).toBe(
    400,
  );
  expect(
    (await save(request, { id: "missing-product", action: "delete" })).status(),
  ).toBe(404);
  const { id } = await (await save(request, draft)).json();
  // Extra fields make a delete request malformed.
  expect(
    (await save(request, { id, action: "delete", status: "Active" })).status(),
  ).toBe(400);
  expect((await save(request, { id, action: "delete" })).ok()).toBeTruthy();
  expect((await catalog(request)).some((p) => p.id === id)).toBeFalsy();
  expect(
    (
      await save(request, { ...draft, id, title: { ar: "تعديل", en: "" } })
    ).status(),
  ).toBe(409);
  expect((await save(request, { id, action: "delete" })).status()).toBe(409);
});

test("audit records field-level changes and keeps legacy entries", async ({
  request,
}) => {
  await admin(request);
  const products = await catalog(request);
  const template = products.find((p) => p.status === "Active")!;
  const created = await save(request, {
    ...template,
    id: undefined,
    origin: undefined,
    handle: `qa-p0-audit-${Date.now()}`,
  });
  const { id } = await created.json();
  // Seed a historical version 1 entry written by the removed EDITOR role,
  // the way history reaches the backend: through the local data import.
  const seed = path.join(dataDir, "legacy-seed");
  const legacy = {
    actor: "local-preview:EDITOR",
    role: "EDITOR",
    timestamp: "2026-12-05T00:00:00.000Z",
    productId: "legacy-fixture",
    before: null,
    after: { id: "legacy-fixture", title: { ar: "سجل قديم", en: "" } },
  };
  await mkdir(seed, { recursive: true });
  await writeFile(
    path.join(seed, "editorial.json"),
    JSON.stringify({ overrides: {}, audit: [legacy] }),
  );
  manage("import_local_data", "--data-dir", seed);
  await safeRemove(seed, runtimeDir);
  try {
    const product = (await catalog(request)).find((p) => p.id === id)!;
    const variant = product.variants[0];
    await save(request, {
      ...product,
      variants: [{ ...variant, price: variant.price + 125 }],
    });
    const all = await auditEntries("product");
    const entries = all.filter((a) => a.productId === id);
    const update = entries.find((a) => a.action === "update")!;
    expect(entries[0]).toMatchObject({ version: 2, action: "create" });
    expect(update).toMatchObject({ version: 2, role: "ADMIN" });
    expect(update.changes).toEqual([
      {
        field: `variants[${variant.id}].price`,
        before: variant.price,
        after: variant.price + 125,
      },
    ]);
    expect("before" in update || "after" in update).toBeFalsy();
    // The historical entry is kept exactly as written.
    expect(all.find((a) => a.productId === "legacy-fixture")).toEqual(legacy);
    expect(JSON.stringify(update).length).toBeLessThan(2000);
  } finally {
    await save(request, { id, action: "delete" });
  }
});
