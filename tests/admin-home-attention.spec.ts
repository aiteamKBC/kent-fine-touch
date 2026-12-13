import { test, expect } from "@playwright/test";
import { localized, type AdminProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";
import { manage } from "./support/backend";

const username = `qa-attention-${Date.now()}`;
const password = "Kent-Attention-Test-2026";

test.beforeAll(() => {
  process.env.KENT_TEST_ATTENTION_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    username,
    "--role",
    "SUPER_ADMIN",
    "--password-env",
    "KENT_TEST_ATTENTION_PASSWORD",
  );
});

for (const locale of ["ar", "en"] as const) {
  test(`attention card opens the matching products and can be cleared (${locale})`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    const signedIn = await page.request.post(`${base}/api/staff/login`, {
      headers: { Origin: base },
      data: { username, password },
    });
    expect(signedIn.ok()).toBeTruthy();
    const response = await page.request.get(`${base}/api/admin/products`);
    expect(response.ok()).toBeTruthy();
    const { products }: { products: AdminProduct[] } = await response.json();
    // Derive the expected set from the isolated catalog, independently of UI code.
    const expected = products.filter((product) => {
      const tracked = product.variants.filter((variant) => variant.tracker);
      return (
        product.status === "Active" &&
        !product.deletedAt &&
        tracked.length > 0 &&
        tracked.reduce((total, variant) => total + variant.inventory, 0) < 5
      );
    });
    expect(expected.length).toBeGreaterThan(0);
    expect(expected.length).toBeLessThan(products.length);

    const ar = locale === "ar";
    const productLabel = ar ? "المنتجات" : "Products";
    const attentionLabel = ar
      ? "منتجات تحتاج اهتمامًا"
      : "Products needing attention";
    const clearLabel = ar ? "إلغاء فلتر المخزون" : "Clear stock filter";
    await page.setViewportSize({ width: 1536, height: 1024 });
    await page.goto(`${base}/kent_admin?section=products`);
    if (!ar)
      await page.getByRole("button", { name: "English", exact: true }).click();

    // Previous catalog filters must not hide the products counted on Home.
    await page
      .locator(".admin-toolbar input")
      .fill("no-product-matches-this-query");
    await page.locator("#admin-category").selectOption("office-sets");
    await expect(page.locator(".product-table tbody tr")).toHaveCount(0);
    await page
      .locator("#admin-navigation")
      .getByRole("button", {
        name: ar ? "الرئيسية" : "Home",
        exact: true,
      })
      .click();
    const card = page.getByRole("button", { name: new RegExp(attentionLabel) });
    await expect(card.locator("strong")).toHaveText(String(expected.length));
    await card.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      productLabel,
    );
    await expect(page.getByRole("button", { name: clearLabel })).toBeVisible();
    await expect(page.locator(".admin-toolbar input")).toHaveValue("");
    await expect(page.locator("#admin-category")).toHaveValue("");
    const names = page
      .getByRole("table", { name: productLabel, exact: true })
      .locator(".product-name");
    await expect(names).toHaveText(
      expected.map((product) => localized(product.title, locale)),
    );

    await page.screenshot({
      path: test.info().outputPath(`attention-desktop-${locale}.png`),
    });
    await page.getByRole("button", { name: clearLabel }).click();
    await expect(names).toHaveCount(products.length);

    // Native button activation also works from the keyboard.
    await page
      .locator("#admin-navigation")
      .getByRole("button", {
        name: ar ? "الرئيسية" : "Home",
        exact: true,
      })
      .click();
    await card.focus();
    await page.keyboard.press("Enter");
    await expect(names).toHaveCount(expected.length);
    await page
      .locator(".status-tabs button")
      .filter({ hasText: ar ? "مخفي" : "Hidden" })
      .click();
    await expect(names).toHaveCount(
      products.filter((product) => product.status === "Hidden").length,
    );
    await expect(page.getByRole("button", { name: clearLabel })).toHaveCount(0);

    await page
      .locator("#admin-navigation")
      .getByRole("button", {
        name: ar ? "الرئيسية" : "Home",
        exact: true,
      })
      .click();
    await page.setViewportSize({ width: 390, height: 844 });
    await card.click();
    await expect(names).toHaveCount(expected.length);
    await expect(
      page.getByRole("button", { name: clearLabel }),
    ).toBeInViewport();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: test.info().outputPath(`attention-mobile-${locale}.png`),
    });
    await page.getByRole("button", { name: clearLabel }).click();
    await expect(names).toHaveCount(products.length);
  });
}
