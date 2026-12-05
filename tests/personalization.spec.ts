import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import type { Product } from "../frontend/src/lib/model";
const base = "http://127.0.0.1:3000";
test("admin form saves a new Active product; customization creates distinct persistent cart lines; rerun preserves editorial changes", async ({
  page,
}) => {
  await page.goto(`${base}/admin`);
  await page.getByRole("button", { name: "فتح إدارة المنتجات" }).click();
  await page.getByRole("button", { name: "إضافة منتج", exact: true }).click();
  const handle = `qa-personal-${Date.now()}`;
  let id = "";
  try {
    await page.getByLabel("اسم المنتج بالعربية *").fill("منتج تحقق بالتخصيص");
    await page
      .getByLabel("اسم المنتج بالإنجليزية")
      .fill("Personalization verification");
    await page.getByLabel("رابط المنتج *").fill(handle);
    await page.getByLabel("السعر (EGP)").fill("500");
    await page.getByLabel("كمية المخزون").fill("5");
    await page.getByLabel("تفعيل التخصيص لهذا المنتج").check();
    await page.getByLabel("رسوم إضافية (جنيه)").fill("50");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
    let product: Product = (
      await (await page.request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.handle === handle);
    id = product.id;
    expect(product.status).toBe("Active");
    await page.goto(`${base}/en/product/${handle}`);
    await page.getByLabel("Engraved name").fill("Kent A");
    await page.locator(".purchase-row .button").click();
    await page.getByLabel("Engraved name").fill("Kent B");
    await page.locator(".purchase-row .button").click();
    await page.goto(`${base}/en/cart`);
    await expect(page.locator(".cart-line")).toHaveCount(2);
    await page.reload();
    await expect(page.locator(".cart-line")).toHaveCount(2);
    await expect(page.locator(".summary strong")).toContainText("1,100");
    execFileSync(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "migration/shopify/import.ts"],
      { cwd: process.cwd(), stdio: "pipe" },
    );
    product = (
      await (await page.request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.id === id);
    expect(product.title.en).toBe("Personalization verification");
    expect(product.variants[0].price).toBe(500);
    expect(product.customization.charge).toBe(50);
  } finally {
    if (id)
      await page.request.post(`${base}/api/admin/products`, {
        headers: { Origin: base },
        data: { id, action: "delete" },
      });
  }
});
