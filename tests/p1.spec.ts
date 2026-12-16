import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Product } from "../frontend/src/lib/model";
import { base, dataDir } from "./support/isolated";

const ids = (html: string) => new Set(html.match(/prd_[a-f0-9]{20}/g) || []);
async function fixture() {
  const { products } = JSON.parse(
    await readFile(path.join(dataDir, "imported.json"), "utf8"),
  ) as { products: Product[] };
  return {
    active: products.filter((p) => p.status === "Active"),
    hidden: products.filter((p) => p.status === "Hidden"),
  };
}

test("valid routes render and unnecessary trailing segments return 404", async ({
  request,
}) => {
  const { active } = await fixture();
  const handle = encodeURIComponent(active[0].handle);
  for (const url of [
    "/ar",
    "/ar/products",
    "/ar/search",
    "/ar/category/office-sets",
    "/ar/category/accessories",
    "/ar/category/crystal",
    `/ar/product/${handle}`,
    "/ar/cart",
    "/ar/about",
    "/ar/contact",
    "/ar/faq",
    "/ar/login",
    "/ar/checkout",
    "/ar/account",
    "/ar/account/orders",
    "/ar/policies",
    "/ar/policies/privacy",
  ])
    expect((await request.get(base + url)).status(), url).toBe(200);
  for (const url of [
    "/fr",
    "/ar/nope",
    "/ar/products/junk",
    "/ar/products/junk/extra",
    "/ar/category/crystal/extra",
    "/ar/category/review",
    "/ar/category/unknown",
    `/ar/product/${handle}/extra`,
    "/ar/product/does-not-exist",
    "/ar/cart/extra",
    "/ar/wishlist/x",
    "/ar/about/extra",
    "/ar/login/x",
    "/ar/account/settings",
    "/ar/account/orders/1",
    "/ar/policies/draft",
    "/ar/policies/shipping", // the store charges no shipping
    "/ar/policies/privacy/extra",
    "/ar/search/term",
  ])
    expect((await request.get(base + url)).status(), url).toBe(404);
});

test("pages carry only the products they render", async ({ request }) => {
  const { active, hidden } = await fixture();
  // Each page's data comes from its own Django address (frontend/src/routes.tsx).
  const text = async (url: string) => (await request.get(base + url)).text();
  const home = await text("/api/storefront/home");
  expect(ids(home).size).toBeLessThanOrEqual(8);
  const product = active.find((p) => p.category === "office-sets")!;
  const detail = await text(
    `/api/storefront/products/${encodeURIComponent(product.handle)}`,
  );
  expect(ids(detail).size).toBeLessThanOrEqual(5); // the product + 4 related
  expect(ids(detail).has(product.id)).toBeTruthy();
  // The page addresses themselves carry no product data.
  for (const url of ["/ar", "/ar/about", "/ar/cart", "/ar/login"])
    expect(ids(await text(url)).size, url).toBe(0);
  // Catalog pages send lightweight cards: no product descriptions.
  const catalog = await text("/api/storefront/catalog");
  expect(ids(catalog).size).toBe(active.length);
  const description = active
    .map((p) => p.description.ar.replace(/<[^>]+>/g, "").trim())
    .find((d) => d.length > 40)!;
  expect(catalog).not.toContain(description.slice(0, 40));
  for (const page of [home, detail, catalog])
    for (const p of hidden) expect(page).not.toContain(p.id);
});

test("item lookup returns only requested visible products and validates input", async ({
  request,
}) => {
  const { active, hidden } = await fixture();
  const wanted = [active[0].id, active[1].id, hidden[0].id, "unknown_id"];
  const response = await request.get(
    `${base}/api/catalog/items?ids=${wanted.join(",")}`,
  );
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["cache-control"]).toContain("no-store");
  const { products } = await response.json();
  expect(products.map((p: { id: string }) => p.id).sort()).toEqual(
    [active[0].id, active[1].id].sort(),
  );
  const body = JSON.stringify(products);
  expect(body).not.toContain("description");
  expect(body).not.toContain("Cost per item");
  expect(
    (await request.get(`${base}/api/catalog/items?ids=a%20b`)).status(),
  ).toBe(400);
  expect(
    (
      await request.get(
        `${base}/api/catalog/items?ids=${Array.from({ length: 101 }, (_, i) => `p${i}`).join(",")}`,
      )
    ).status(),
  ).toBe(400);
  expect(
    (await (await request.get(`${base}/api/catalog/items`)).json()).products,
  ).toEqual([]);
});

test("no wishlist anywhere; old wishlist links open the products", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/ar/products`);
  await expect(page.locator(".product-card").first()).toBeVisible();
  await expect(page.locator(".wish-button")).toHaveCount(0);
  await expect(
    page.locator(".header-actions a[href$='/wishlist']"),
  ).toHaveCount(0);
  await page.goto(`${base}/ar/wishlist`);
  await expect(page).toHaveURL(`${base}/ar/products`);
  await page.goto(`${base}/en/wishlist`);
  await expect(page).toHaveURL(`${base}/ar/products`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("Admin does not see staff management at all", async ({ page }) => {
  const preview = await page.request.post(`${base}/api/preview-session`, {
    headers: { Origin: base },
    data: { role: "ADMIN" },
  });
  expect(preview.ok()).toBeTruthy();
  await page.goto(`${base}/kent_admin`);
  // Staff land on Home.
  await expect(
    page.getByRole("heading", { name: /صباح الخير|مساء الخير/ }),
  ).toBeVisible();
  // Not even a locked item: Admins have no staff management (owner decision).
  await expect(
    page.locator(".admin-sidebar nav button", { hasText: "إدارة الموظفين" }),
  ).toHaveCount(0);
  // A direct link does not open it either.
  await page.goto(`${base}/kent_admin?section=staff`);
  await expect(
    page.getByRole("heading", { name: /صباح الخير|مساء الخير/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "إدارة الموظفين" }),
  ).toHaveCount(0);
  // Technical integrations were removed from the dashboard (owner decision).
  await expect(
    page.locator(".admin-sidebar nav button", { hasText: "التكاملات التقنية" }),
  ).toHaveCount(0);
});
