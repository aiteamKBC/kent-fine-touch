import { expect, test, type Locator } from "@playwright/test";
import { available, type PublicProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";

async function openDisclosure(trigger: Locator) {
  await expect(async () => {
    if ((await trigger.getAttribute("aria-expanded")) === "false")
      await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true", {
      timeout: 1500,
    });
  }).toPass({ timeout: 15000 });
}

test("products and categories share catalog filters and one header entry", async ({
  page,
  request,
}) => {
  const { products } = (await (
    await request.get(`${base}/api/catalog`)
  ).json()) as { products: PublicProduct[] };
  const crystal = products.filter((product) => product.category === "crystal");
  const prices = products
    .flatMap((product) => product.variants.map((variant) => variant.price))
    .filter((price) => price > 0)
    .sort((a, b) => a - b);
  const limit = prices[Math.floor(prices.length / 2)];
  const eligible = (items: PublicProduct[]) =>
    items.filter((product) =>
      product.variants.some(
        (variant) => available(variant) && variant.price <= limit,
      ),
    ).length;

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/ar/products`, { waitUntil: "domcontentloaded" });
  const cards = page.locator(".catalog-grid .product-card");
  const filters = page.getByRole("button", { name: "تصفية المنتجات" });
  const categories = page.getByRole("navigation", { name: "الفئات" });
  const maximumPrice = page.getByRole("spinbutton", {
    name: "الحد الأقصى للسعر (ج.م.)",
  });
  const stock = page.getByRole("checkbox", { name: "المتاح للشراء فقط" });
  const clear = page
    .locator("#catalog-filter-fields")
    .getByRole("button", { name: "مسح الفلاتر" });

  await expect(cards).toHaveCount(products.length);
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  await openDisclosure(filters);
  await maximumPrice.fill(String(limit));
  await stock.check();
  await expect(cards).toHaveCount(eligible(products));
  await clear.click();
  await expect(cards).toHaveCount(products.length);

  const crystalLink = categories.getByRole("link", { name: "ستاندات كريستال" });
  await crystalLink.press("Enter");
  await expect(page).toHaveURL(`${base}/ar/category/crystal`, {
    timeout: 15000,
  });
  await expect(crystalLink).toHaveAttribute("aria-current", "page");
  await expect(
    page.locator(".desktop-nav").getByRole("link", { name: "المنتجات" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(cards).toHaveCount(crystal.length);
  await openDisclosure(filters);
  await maximumPrice.fill(String(limit));
  await stock.check();
  await expect(cards).toHaveCount(eligible(crystal));

  await categories.getByRole("link", { name: "كل الفئات" }).click();
  await expect(page).toHaveURL(`${base}/ar/products`, { timeout: 15000 });
  await expect(cards).toHaveCount(products.length);
  await expect(filters).toHaveAttribute("aria-expanded", "false");
});

test("the shared catalog filters fit mobile in Arabic", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/ar/category/accessories`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page
      .getByRole("navigation", { name: "الفئات" })
      .getByRole("link", { name: "إكسسوارات المكتب" }),
  ).toHaveAttribute("aria-current", "page");
  const menu = page.getByRole("button", { name: "القائمة", exact: true });
  await openDisclosure(menu);
  const mobileNavigation = page.getByRole("navigation", { name: "القائمة" });
  await expect(
    mobileNavigation.getByRole("link", { name: "المنتجات", exact: true }),
  ).toHaveAttribute("href", "/ar/products");
  await expect(
    mobileNavigation.locator('a[href^="/ar/category/"]'),
  ).toHaveCount(0);
  await expect(
    mobileNavigation.getByText("حسب الفئة", { exact: true }),
  ).toHaveCount(0);
  await mobileNavigation.getByRole("button", { name: "إغلاق القائمة" }).click();
  await openDisclosure(page.getByRole("button", { name: "تصفية المنتجات" }));
  await page.getByRole("spinbutton", { name: "الحد الأقصى للسعر (ج.م.)" }).fill("0");
  await expect(page.locator(".catalog .empty-state")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "مسح الفلاتر" }).click();
  await expect(page.locator(".catalog-grid")).toBeVisible();
});

test("catalog cards stay compact and the toolbar stays aligned when the viewport narrows", async ({
  page,
}) => {
  await page.goto(`${base}/ar/products`, { waitUntil: "domcontentloaded" });
  const grid = page.locator(".catalog-grid");
  for (const [width, columns] of [
    [1440, 4],
    [1024, 4],
    [760, 3],
    [390, 2],
    [320, 2],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(
        () =>
          grid.evaluate((node) => {
            const cards = Array.from(node.children);
            const top = cards[0].getBoundingClientRect().top;
            return cards.filter(
              (card) => Math.abs(card.getBoundingClientRect().top - top) < 1,
            ).length;
          }),
        { message: `Catalog columns at ${width}px` },
      )
      .toBe(columns);
    const layout = await page
      .locator(".catalog-toolbar")
      .evaluate((toolbar) => {
        const top = (selector: string) =>
          toolbar.querySelector(selector)!.getBoundingClientRect().top;
        const catalog = toolbar.closest(".catalog")!;
        const gridBounds = catalog
          .querySelector(".catalog-grid")!
          .getBoundingClientRect();
        const aligned = [
          ".catalog-hero",
          ".catalog-categories",
          ".catalog-toolbar",
        ].every((selector) => {
          const bounds = catalog
            .querySelector(selector)!
            .getBoundingClientRect();
          return (
            Math.abs(bounds.left - gridBounds.left) < 1 &&
            Math.abs(bounds.right - gridBounds.right) < 1
          );
        });
        return {
          search: top(".search-field"),
          sort: top(".catalog-sort"),
          filter: top(".catalog-filter-toggle"),
          scrollWidth: document.documentElement.scrollWidth,
          aligned,
        };
      });
    expect(layout.scrollWidth).toBeLessThanOrEqual(width);
    expect(layout.aligned).toBe(true);
    expect(Math.abs(layout.sort - layout.filter)).toBeLessThan(2);
    if (width >= 760)
      expect(Math.abs(layout.search - layout.filter)).toBeLessThan(2);
    expect(
      (await grid.locator(".product-card").first().boundingBox())!.height,
    ).toBeLessThan(300);
    await expect(grid.locator(".product-visual img").first()).toHaveCSS(
      "object-fit",
      "contain",
    );
    if (width === 1440) {
      const dimensions = await grid.evaluate((node) => ({
        card: node.firstElementChild!.getBoundingClientRect().width,
        catalog: node.closest(".catalog")!.getBoundingClientRect().width,
        gap: Number.parseFloat(getComputedStyle(node).columnGap),
      }));
      expect(dimensions.card).toBeCloseTo(
        (dimensions.catalog - 4 * dimensions.gap) / 5,
        1,
      );
    }
  }
});
