import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { base, dataDir } from "./support/isolated";
import type { Product } from "../frontend/src/lib/model";
import { officeDetails } from "../frontend/src/lib/localization/office-details";
import { storeDictionaries as text } from "../frontend/src/lib/localization/store-dictionaries";

async function fixtures() {
  const { products } = JSON.parse(
    await readFile(path.join(dataDir, "imported.json"), "utf8"),
  ) as { products: Product[] };
  const sets = products.filter(
    (p) => p.status === "Active" && p.category === "office-sets",
  );
  return {
    sets,
    accessory: products.find(
      (p) => p.category === "accessories" && p.status === "Active",
    )!,
  };
}
const url = (locale: string, p: Product) =>
  `${base}/${locale}/product/${encodeURIComponent(p.handle)}`;

test("Office Set variant choices remain required and unavailable inventory cannot be added", async ({
  page,
}) => {
  const { sets } = await fixtures();
  const source = sets[0];
  const handle = `office-variant-qa-${Date.now()}`;
  await page.request.post(`${base}/api/preview-session`, {
    headers: { Origin: base },
    data: { role: "ADMIN" },
  });
  const response = await page.request.post(`${base}/api/admin/products`, {
    headers: { Origin: base },
    data: {
      ...source,
      id: undefined,
      source: undefined,
      handle,
      images: [],
      title: { ar: "طقم اختبار", en: "Office variant fixture" },
      variants: ["A", "B"].map((value, index) => ({
        ...source.variants[0],
        id: `office-qa-${value}`,
        options: [{ name: "Color", value }],
        tracker: "shopify",
        policy: "deny",
        price: 100 + index * 25,
        inventory: index * 2,
        image: "",
        incomplete: false,
      })),
    },
  });
  expect(response.ok()).toBeTruthy();
  const { id } = await response.json();
  try {
    await page.goto(`${base}/ar/product/${handle}`);
    const add = page
      .getByRole("button", { name: text.ar.add, exact: true })
      .first();
    const select = page.getByRole("combobox", { name: text.ar.options });
    await expect(select).toBeVisible();
    await expect(add).toBeDisabled();
    await select.selectOption({ index: 1 });
    await expect(add).toBeEnabled();
    const selected = await select.inputValue();
    await add.click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("kent-cart") || "[]")[0]?.variantId,
        ),
      )
      .toBe(selected);
  } finally {
    await page.request.post(`${base}/api/admin/products`, {
      headers: { Origin: base },
      data: { id, action: "delete" },
    });
  }
});

test("Office Sets has disjoint photo galleries, Arabic tabs and a keyboard-operable modal", async ({
  page,
}) => {
  const { sets } = await fixtures();
  const t = officeDetails.ar;
  await page.goto(url("ar", sets[0]));
  const main = page.getByRole("button", { name: t.view, exact: true });
  const dims = page.getByRole("region", { name: t.dimensions });
  const before = await main.locator("img").getAttribute("src");
  const dimensionSrc = await dims
    .locator("img")
    .evaluateAll((images) => images.map((img) => img.getAttribute("src")));
  const thumbnailSrc = await page
    .locator("button[aria-pressed] img")
    .evaluateAll((images) => images.map((img) => img.getAttribute("src")));
  expect(dimensionSrc.length).toBeGreaterThan(4);
  expect(thumbnailSrc.length).toBeGreaterThan(4);
  expect(thumbnailSrc.some((src) => dimensionSrc.includes(src))).toBe(false);
  expect(dimensionSrc).not.toContain(before);
  await page.getByRole("button", { name: t.next, exact: true }).first().click();
  await expect(main.locator("img")).not.toHaveAttribute("src", before!);
  await expect(page.locator('button[aria-pressed="true"]:has(img)')).toHaveCSS(
    "outline-color",
    "rgb(126, 112, 100)",
  );
  await main.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: t.zoomIn }).click();
  await expect(dialog.getByRole("status")).toHaveText("150%");
  const photo = await dialog.locator("img").getAttribute("src");
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.locator("img")).not.toHaveAttribute("src", photo!);
  await expect(dialog.getByRole("status")).toHaveText("100%");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(main).toBeFocused();
  const firstCard = dims.locator("button:has(img)").first();
  await firstCard.click();
  await expect(dialog.locator("img")).toHaveAttribute("src", dimensionSrc[0]!);
  await dialog.getByRole("button", { name: t.close }).click();
  await expect(firstCard).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(firstCard).toBeFocused();
  await expect(firstCard).toHaveCSS("outline-style", "solid");
  await expect(firstCard).toHaveCSS("outline-color", "rgb(76, 66, 57)");
  await page.getByRole("tab", { name: t.description }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: t.contents })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tabpanel")).toContainText("حامل");
  await page.getByRole("tab", { name: t.specs }).click();
  await expect(page.getByRole("tabpanel")).toContainText(t.wood);
  await expect(page.getByText(/جلد|leather/i)).toHaveCount(0);
  await expect(page.getByText(text.ar.stock, { exact: true })).toHaveCount(0);
});

test("The dimensions track displays four, two and one cards and scrolls both ways", async ({
  page,
}) => {
  const { sets } = await fixtures();
  const t = officeDetails.ar;
  await page.goto(url("ar", sets[0]));
  const region = page.getByRole("region", { name: t.dimensions });
  const cards = region.locator("button:has(img)");
  await expect(cards.first()).toBeVisible();
  for (const [width, expected] of [
    [1440, 4],
    [850, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        cards.evaluateAll((buttons) => {
          const track = buttons[0].parentElement!.getBoundingClientRect();
          return buttons.filter((button) => {
            const rect = button.getBoundingClientRect();
            return rect.left >= track.left - 1 && rect.right <= track.right + 1;
          }).length;
        }),
      )
      .toBe(expected);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  const track = cards.first().locator("..");
  await region.getByRole("button", { name: t.next, exact: true }).click();
  await expect
    .poll(() => track.evaluate((el) => el.scrollLeft))
    .toBeLessThan(0);
  await region.getByRole("button", { name: t.previous, exact: true }).click();
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBe(0);
  await expect(page.locator("[data-product-detail]")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: t.contents })).toBeVisible();
});

test("Office Sets quantity uses the existing cart state, with no wishlist", async ({
  page,
}) => {
  const { sets } = await fixtures();
  const p = sets.find(
    (p) =>
      p.variants[0].price > 0 &&
      (!p.variants[0].tracker ||
        p.variants[0].inventory >= 2 ||
        p.variants[0].policy === "continue"),
  )!;
  await page.goto(url("ar", p));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expect(page.getByRole("group", { name: text.ar.custom })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: officeDetails.ar.more }).click();
  await expect(
    page.getByRole("spinbutton", { name: text.ar.quantity }),
  ).toHaveValue("2");
  await page
    .getByRole("button", { name: text.ar.add, exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: text.ar.wishlist }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [line] = JSON.parse(localStorage.getItem("kent-cart") || "[]");
        return [line?.productId, line?.variantId, line?.quantity];
      }),
    )
    .toEqual([p.id, p.variants[0].id, 2]);
});
