import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Product } from "../frontend/src/lib/model";
const base = "http://127.0.0.1:3000";
test("public routes and API exclude hidden products; anonymous admin cannot read or mutate", async ({
  request,
}) => {
  const imported = JSON.parse(
    await readFile("database/local/imported.json", "utf8"),
  ) as { products: Product[] };
  const hidden = imported.products.find((p) => p.status === "Hidden")!;
  const r = await request.get(`${base}/api/catalog`);
  expect(r.ok()).toBeTruthy();
  const { products } = await r.json();
  expect(products).toHaveLength(47);
  expect(JSON.stringify(products)).not.toContain("Cost per item");
  expect(products.some((p: Product) => p.id === hidden.id)).toBeFalsy();
  expect(
    (await request.get(`${base}/ar/product/${hidden.handle}`)).status(),
  ).toBe(404);
  expect((await request.get(`${base}/api/admin/products`)).status()).toBe(401);
  expect(
    (
      await request.post(`${base}/api/admin/products`, {
        headers: { Origin: base },
        data: {},
      })
    ).status(),
  ).toBe(403);
  const admin = await request.get(`${base}/admin`);
  expect(await admin.text()).not.toContain(hidden.title.ar);
});
test("Editor mutations persist, default Active, enforce stock and hide direct public access", async ({
  request,
}) => {
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers: { Origin: base },
        data: { role: "EDITOR" },
      })
    ).ok(),
  ).toBeTruthy();
  const catalog = await (
    await request.get(`${base}/api/admin/products`)
  ).json();
  expect(catalog.products.length).toBeGreaterThanOrEqual(213);
  for (const operation of [
    "orders",
    "customers",
    "reports",
    "payments",
    "staff",
    "technical",
    "design",
  ])
    expect((await request.get(`${base}/api/admin/${operation}`)).status()).toBe(
      403,
    );
  const source: Product = catalog.products[0];
  const handle = `qa-${Date.now()}`;
  const draft = {
    ...source,
    id: undefined,
    status: undefined,
    handle,
    title: { ar: "منتج اختبار محلي", en: "Local verification product" },
    variants: [
      {
        ...source.variants[0],
        id: `qa-${Date.now()}`,
        price: 1250,
        inventory: 0,
        tracker: "local",
        policy: "deny",
      },
    ],
    source: undefined,
  };
  const created = await request.post(`${base}/api/admin/products`, {
    headers: { Origin: base },
    data: draft,
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  try {
    let p: Product = (
      await (await request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.id === id);
    expect(p.status).toBe("Active");
    expect(p.variants[0].price).toBe(1250);
    const visible = await request.get(`${base}/en/product/${handle}`);
    expect(visible.status()).toBe(200);
    expect(await visible.text()).toContain("Out of stock");
    p = {
      ...p,
      status: "Hidden",
      variants: [{ ...p.variants[0], price: 1300, inventory: 4 }],
    };
    expect(
      (
        await request.post(`${base}/api/admin/products`, {
          headers: { Origin: base },
          data: p,
        })
      ).ok(),
    ).toBeTruthy();
    expect((await request.get(`${base}/ar/product/${handle}`)).status()).toBe(
      404,
    );
    const persisted: Product = (
      await (await request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.id === id);
    expect(persisted.status).toBe("Hidden");
    expect(persisted.variants[0].price).toBe(1300);
    expect(persisted.variants[0].inventory).toBe(4);
    const fsState = JSON.parse(
      await readFile("database/local/editorial.json", "utf8"),
    );
    expect(
      fsState.audit.some(
        (a: { productId: string; role: string; timestamp: string }) =>
          a.productId === id && a.role === "EDITOR" && a.timestamp,
      ),
    ).toBeTruthy();
    // Missing Origin is rejected even with a valid development role cookie.
    expect(
      (await request.post(`${base}/api/admin/products`, { data: p })).status(),
    ).toBe(403);
  } finally {
    await request.post(`${base}/api/admin/products`, {
      headers: { Origin: base },
      data: { id, action: "delete" },
    });
  }
});
test("desktop storefront search, variant selection, cart, wishlist, refresh and language switch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/ar`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".hero h1")).toBeVisible();
  await page.screenshot({
    path: "test-results/home-desktop-ar.png",
    fullPage: true,
  });
  expect(
    await page
      .locator(".hero-image>img")
      .evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0),
  ).toBeTruthy();
  await page.locator(".language").click();
  await expect(page).toHaveURL(`${base}/en`);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.goto(`${base}/en/products`);
  await page.getByRole("searchbox").count();
  await page.locator(".search-field input").fill("فيلورا");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.locator(".wish-button").click();
  await page.reload();
  await expect(page.locator(".product-card")).toHaveCount(47);
  await page.locator(".search-field input").fill("فيلورا");
  await expect(page.locator(".wish-button")).toHaveClass(/selected/);
  await page.locator(".product-meta h3 a").click();
  await page
    .locator(".purchase-row")
    .getByRole("button", { name: "Add to bag", exact: true })
    .click();
  await page.goto(`${base}/en/cart`);
  await expect(page.locator(".cart-line")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".cart-line")).toHaveCount(1);
  await page.goto(`${base}/en/wishlist`);
  await expect(page.locator(".product-card")).toHaveCount(1);
  const { products } = await (
    await page.request.get(`${base}/api/catalog`)
  ).json();
  const multi = products.find(
    (p: Product) =>
      p.variants.length > 1 && p.variants.filter((v) => v.price > 0).length > 1,
  );
  if (multi) {
    await page.goto(`${base}/en/product/${multi.handle}`);
    const select = page.locator(".detail-copy>label select");
    await select.selectOption(multi.variants[0].id);
    await page
      .locator(".purchase-row")
      .getByRole("button", { name: "Add to bag", exact: true })
      .click();
    await select.selectOption(multi.variants[1].id);
    await page
      .locator(".purchase-row")
      .getByRole("button", { name: "Add to bag", exact: true })
      .click();
    await page.goto(`${base}/en/cart`);
    await expect(page.locator(".cart-line")).toHaveCount(3);
  }
});
test("mobile RTL and LTR do not overflow; product editor works with keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/ar`);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/home-mobile-ar.png",
    fullPage: true,
  });
  await page.locator(".mobile-menu").click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await page
    .locator(".mobile-nav")
    .getByRole("link", { name: "المنتجات", exact: true })
    .click();
  await expect(page.locator(".filters")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.goto(`${base}/en`);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.goto(`${base}/admin`);
  await page.getByRole("button", { name: "فتح إدارة المنتجات" }).click();
  await expect(page.locator(".product-table")).toBeVisible();
  await page.getByRole("button", { name: "إضافة منتج", exact: true }).click();
  await expect(page.locator("dialog")).toBeVisible();
  await expect(page.getByLabel("اسم المنتج بالعربية *")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "test-results/admin-desktop.png",
    fullPage: false,
  });
});
