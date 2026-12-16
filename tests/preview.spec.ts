import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { auditEntries } from "./support/backend";
import path from "node:path";
import type { Product } from "../frontend/src/lib/model";
import { base, dataDir } from "./support/isolated";
test("public routes and API exclude hidden products; anonymous admin cannot read or mutate", async ({
  request,
}) => {
  const imported = JSON.parse(
    await readFile(path.join(dataDir, "imported.json"), "utf8"),
  ) as { products: Product[] };
  const hidden = imported.products.find((p) => p.status === "Hidden")!;
  const active = imported.products.filter((p) => p.status === "Active");
  const r = await request.get(`${base}/api/catalog`);
  expect(r.ok()).toBeTruthy();
  const { products } = await r.json();
  expect(products).toHaveLength(active.length);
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
  const admin = await request.get(`${base}/kent_admin`);
  expect(await admin.text()).not.toContain(hidden.title.ar);
});
test("Admin mutations persist, default Active, enforce stock and hide direct public access", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers: { Origin: base },
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  const catalog = await (
    await request.get(`${base}/api/admin/products`)
  ).json();
  expect(catalog.products.length).toBeGreaterThanOrEqual(213);
  // Admin: commerce operations allowed; staff management and technical
  // integrations remain Super Admin only.
  for (const operation of ["orders", "customers", "history", "design"])
    expect((await request.get(`${base}/api/admin/${operation}`)).status()).toBe(
      200,
    );
  expect((await request.get(`${base}/api/admin/technical`)).status()).toBe(403);
  expect((await request.get(`${base}/api/admin/staff`)).status()).toBe(403);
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
    const visible = await request.get(`${base}/ar/product/${handle}`);
    expect(visible.status()).toBe(200);
    // The page renders in the browser, so look at it there.
    await page.goto(`${base}/ar/product/${handle}`);
    await expect(page.getByText("نفد المخزون").first()).toBeVisible();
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
    expect(
      (await auditEntries("product", id)).some(
        (a) => a.productId === id && a.role === "ADMIN" && Boolean(a.timestamp),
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
test("desktop storefront search, variant selection and cart persist after refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/ar`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".home-hero h1")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("home-desktop-ar.png"),
    fullPage: true,
  });
  expect(
    await page
      .locator(".hero-image>img")
      .evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0),
  ).toBeTruthy();
  await page.goto(`${base}/ar/products`);
  await page.getByRole("searchbox").count();
  await page.locator(".search-field input").fill("فيلورا");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.reload();
  const publicCount = (
    await (await page.request.get(`${base}/api/catalog`)).json()
  ).products.length;
  await expect(page.locator(".product-card")).toHaveCount(publicCount);
  await page.locator(".search-field input").fill("فيلورا");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.locator(".product-meta h3 a").click();
  await page
    .getByRole("button", { name: /^أضف إلى (السلة|الحقيبة)$/ })
    .first()
    .click();
  await page.goto(`${base}/ar/cart`);
  await expect(page.locator(".cart-line")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".cart-line")).toHaveCount(1);
  const { products } = await (
    await page.request.get(`${base}/api/catalog`)
  ).json();
  const multi = products.find(
    (p: Product) =>
      p.variants.length > 1 && p.variants.filter((v) => v.price > 0).length > 1,
  );
  if (multi) {
    await page.goto(`${base}/ar/product/${multi.handle}`);
    const select = page.getByRole("combobox", { name: "الخيارات" });
    await select.selectOption(multi.variants[0].id);
    await page
      .getByRole("button", { name: /^أضف إلى (السلة|الحقيبة)$/ })
      .first()
      .click();
    await select.selectOption(multi.variants[1].id);
    await page
      .getByRole("button", { name: /^أضف إلى (السلة|الحقيبة)$/ })
      .first()
      .click();
    await page.goto(`${base}/ar/cart`);
    await expect(page.locator(".cart-line")).toHaveCount(3);
  }
});
test("mobile Arabic storefront does not overflow; product editor works with keyboard focus", async ({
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
    path: test.info().outputPath("home-mobile-ar.png"),
    fullPage: true,
  });
  await page.locator(".mobile-menu").click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await page
    .locator(".mobile-nav")
    .getByRole("link", { name: "المنتجات", exact: true })
    .click();
  await expect(page.locator(".catalog-grid")).toBeVisible();
  await expect(page.locator(".filters")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const preview = await page.request.post(`${base}/api/preview-session`, {
    headers: { Origin: base },
    data: { role: "ADMIN" },
  });
  expect(preview.ok()).toBeTruthy();
  await page.goto(`${base}/kent_admin?section=products`);
  await expect(page.locator(".product-table")).toBeVisible();
  await page.getByRole("button", { name: "إضافة منتج", exact: true }).click();
  await expect(page.locator("dialog")).toBeVisible();
  await expect(page.getByLabel("اسم المنتج بالعربية *")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: test.info().outputPath("admin-desktop.png"),
    fullPage: false,
  });
});
