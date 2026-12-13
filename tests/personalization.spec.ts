import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import type { Product } from "../frontend/src/lib/model";
import { base, dataDir } from "./support/isolated";
import { manage } from "./support/backend";
test("admin form saves a new Active product; customization creates distinct persistent cart lines; rerun preserves editorial changes", async ({
  page,
}) => {
  const preview = await page.request.post(`${base}/api/preview-session`, {
    headers: { Origin: base },
    data: { role: "ADMIN" },
  });
  expect(preview.ok()).toBeTruthy();
  await page.goto(`${base}/kent_admin?section=products`);
  await page.getByRole("button", { name: "إضافة منتج", exact: true }).click();
  const handle = `qa-personal-${Date.now()}`;
  let id = "";
  try {
    await page.getByLabel("اسم المنتج بالعربية *").fill("منتج تحقق بالتخصيص");
    await page.getByLabel("رابط المنتج *").fill(handle);
    await page.getByLabel("السعر (EGP)").fill("500");
    await page.getByLabel("كمية المخزون").fill("5");
    await page.getByLabel("تفعيل التخصيص لهذا المنتج").check();
    // Personalization is free: the editor has no charge field.
    await expect(page.getByLabel("رسوم إضافية (جنيه)")).toHaveCount(0);
    await expect(page.getByText("التخصيص مجاني لكل المنتجات.")).toBeVisible();
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
    let product: Product = (
      await (await page.request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.handle === handle);
    id = product.id;
    expect(product.status).toBe("Active");
    await page.goto(`${base}/ar/product/${handle}`);
    await page
      .getByRole("button", { name: /^(تخصيص|تعديل)$/ })
      .first()
      .click();
    await page.getByLabel("الاسم للنقش").fill("Kent A");
    await page.getByRole("button", { name: "حفظ التخصيص" }).click();
    await page
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: /^(تخصيص|تعديل)$/ })
      .first()
      .click();
    await page.getByLabel("الاسم للنقش").fill("Kent B");
    await page.getByRole("button", { name: "حفظ التخصيص" }).click();
    await page
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    await page.goto(`${base}/ar/cart`);
    await expect(page.locator(".cart-line")).toHaveCount(2);
    await page.reload();
    await expect(page.locator(".cart-line")).toHaveCount(2);
    await expect(page.locator(".summary strong")).toContainText("1,000");
    execFileSync(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "migration/shopify/import.ts"],
      // Re-import into the isolated fixture only.
      {
        cwd: process.cwd(),
        stdio: "pipe",
        env: { ...process.env, KENT_DATA_DIR: dataDir },
      },
    );
    // And the backend refreshes its Shopify snapshot from the new import.
    manage("import_local_data", "--data-dir", dataDir);
    product = (
      await (await page.request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: Product) => p.id === id);
    expect(product.title.ar).toBe("منتج تحقق بالتخصيص");
    expect(product.variants[0].price).toBe(500);
    expect(product.customization.enabled).toBe(true);
  } finally {
    if (id)
      await page.request.post(`${base}/api/admin/products`, {
        headers: { Origin: base },
        data: { id, action: "delete" },
      });
  }
});
