import { expect, test, type APIRequestContext } from "@playwright/test";
import { base } from "./support/isolated";
import type { PublicProduct } from "../frontend/src/lib/model";
import { officeDetails } from "../frontend/src/lib/localization/office-details";

async function catalog(request: APIRequestContext) {
  const response = await request.get(`${base}/api/catalog`);
  return ((await response.json()) as { products: PublicProduct[] }).products;
}
const url = (locale: string, p: PublicProduct) =>
  `${base}/${locale}/product/${encodeURIComponent(p.handle)}`;

test("Accessory page enlarges the actual photo and separates real annotations and product facts", async ({
  page,
}) => {
  const product = (await catalog(page.request)).find((p) =>
    p.id.startsWith("prd_1b62a"),
  )!;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url("ar", product));
  const detail = page.locator('[data-product-detail="accessories"]');
  const t = officeDetails.ar;
  const main = detail.getByRole("button", { name: t.view, exact: true });
  const img = main.locator("img");
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(100);
  const frame = img.locator("..");
  expect(await frame.evaluate((el) => getComputedStyle(el).overflow)).toBe(
    "hidden",
  );
  const ratio = await img.evaluate((img) => {
    const frame = img.parentElement!.getBoundingClientRect();
    const displayed = img.getBoundingClientRect();
    return {
      widthZoom: displayed.width / frame.width,
      heightZoom: displayed.height / frame.height,
    };
  });
  expect(ratio.widthZoom).toBeGreaterThan(1.05);
  expect(ratio.heightZoom).toBeGreaterThan(1.4);
  const dimensions = detail.getByRole("region", { name: t.dimensions });
  const dimensionImages = await dimensions
    .locator("img")
    .evaluateAll((img) => img.map((i) => i.getAttribute("src")));
  const images = await detail
    .locator("button[aria-pressed] img")
    .evaluateAll((img) => img.map((i) => i.getAttribute("src")));
  expect(dimensionImages.length).toBeGreaterThan(0);
  expect(dimensionImages.some((src) => images.includes(src))).toBe(false);
  await expect(detail.getByText("متوفر", { exact: true })).toHaveCount(0);
  await expect(
    detail.getByRole("button", { name: "أضف إلى السلة", exact: true }),
  ).toBeVisible();
  await detail.getByRole("tab", { name: t.specs }).click();
  await expect(detail.getByRole("tabpanel")).toContainText("خشب");
  await expect(detail.getByRole("tabpanel")).not.toContainText(/cm|كيلو/);
  await dimensions.locator("button:has(img)").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("img")).toHaveAttribute(
    "src",
    dimensionImages[0]!,
  );
  expect(
    await dialog
      .locator("img")
      .evaluate((el) => getComputedStyle(el).objectFit),
  ).toBe("contain");
  await page.keyboard.press("+");
  await expect(dialog.getByRole("status")).toHaveText("150%");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("Crystal product keeps actual variants and cart across layouts", async ({
  page,
}) => {
  const product = (await catalog(page.request)).find((p) =>
    p.id.startsWith("prd_6b2c4"),
  )!;
  await page.goto(url("ar", product));
  const detail = page.locator('[data-product-detail="crystal"]');
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const gallery = detail.getByRole("button", {
    name: officeDetails.ar.view,
    exact: true,
  });
  const original = await gallery.locator("img").getAttribute("src");
  await detail
    .getByRole("button", { name: officeDetails.ar.next, exact: true })
    .first()
    .click();
  await expect(gallery.locator("img")).not.toHaveAttribute("src", original!);
  for (const width of [1440, 850, 390]) {
    await page.setViewportSize({ width, height: 860 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  const select = detail.getByRole("combobox");
  const variant = product.variants.find(
    (v) =>
      !v.incomplete &&
      v.price > 0 &&
      (!v.tracker || v.inventory > 0 || v.policy === "continue"),
  )!;
  await select.selectOption(variant.id);
  await detail
    .getByRole("button", { name: "أضف إلى السلة", exact: true })
    .click();
  // No wishlist (owner decision).
  await expect(detail.getByRole("button", { name: "المفضلة" })).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [line] = JSON.parse(localStorage.getItem("kent-cart") || "[]");
        return [line?.productId, line?.variantId];
      }),
    )
    .toEqual([product.id, variant.id]);
});

test("Products with no reviewed dimension photos do not show a dimension section or unverified claims", async ({
  page,
}) => {
  const product = (await catalog(page.request)).find((p) =>
    p.id.startsWith("prd_16b5d"),
  )!;
  await page.goto(url("ar", product));
  const detail = page.locator('[data-product-detail="crystal"]');
  await expect(
    detail.getByRole("region", { name: officeDetails.ar.dimensions }),
  ).toHaveCount(0);
  await expect(detail.getByRole("tabpanel")).not.toContainText(
    /نقي|حفر بالليزر/,
  );
  await expect(detail.getByRole("combobox")).toHaveCount(1);
  await detail.getByRole("tab", { name: officeDetails.ar.specs }).click();
  await expect(detail.getByRole("tabpanel")).toContainText("حامل كروت");
  await expect(detail.getByRole("tabpanel")).not.toContainText(
    /100\s*%|حفر بالليزر/,
  );
});

test("Crystal checkout remains disabled for an exhausted tracked variant", async ({
  page,
}) => {
  const source = (await catalog(page.request)).find((p) =>
    p.id.startsWith("prd_6b2c4"),
  )!;
  const origin = { Origin: base };
  const handle = `crystal-stock-qa-${Date.now()}`;
  await page.request.post(`${base}/api/preview-session`, {
    headers: origin,
    data: { role: "ADMIN" },
  });
  const created = await page.request.post(`${base}/api/admin/products`, {
    headers: origin,
    data: {
      ...source,
      id: undefined,
      handle,
      images: [],
      title: { ar: "اختبار مخزون", en: "Stock fixture" },
      variants: [
        {
          ...source.variants[0],
          price: 90,
          inventory: 0,
          tracker: "shopify",
          policy: "deny",
          image: "",
          incomplete: false,
        },
      ],
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  try {
    await page.goto(`${base}/ar/product/${handle}`);
    const detail = page.locator('[data-product-detail="crystal"]');
    await expect(
      detail.getByRole("button", { name: "أضف إلى السلة", exact: true }),
    ).toBeDisabled();
    await expect(
      detail.getByText("نفد المخزون", { exact: true }),
    ).toBeVisible();
    await expect(detail.getByText("متوفر", { exact: true })).toHaveCount(0);
  } finally {
    await page.request.post(`${base}/api/admin/products`, {
      headers: origin,
      data: { id, action: "delete" },
    });
  }
});
