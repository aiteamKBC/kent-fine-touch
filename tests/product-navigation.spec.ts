import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

for (const category of ["office-sets", "crystal", "accessories"]) {
  test(`${category} details open at the top from listings and related products`, async ({
    page,
  }) => {
    await page.setViewportSize(
      category === "accessories"
        ? { width: 390, height: 844 }
        : { width: 1440, height: 620 },
    );
    await page.goto(`${base}/ar/category/${category}`);

    const cardImage = page.locator("main .product-visual a").last();
    const productUrl = await cardImage.getAttribute("href");
    await cardImage.scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    await cardImage.click();
    await expect(page).toHaveURL(new URL(productUrl!, base).href, {
      timeout: 15000,
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("main h1")).toBeInViewport();

    const relatedTitle = page.locator("main .product-card h3 a").first();
    const relatedUrl = await relatedTitle.getAttribute("href");
    await relatedTitle.scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(300);
    await relatedTitle.click();
    await expect(page).toHaveURL(new URL(relatedUrl!, base).href, {
      timeout: 15000,
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("main h1")).toBeInViewport();
  });
}
