import { test, expect, type Locator } from "@playwright/test";
import { base } from "./support/isolated";

async function pair(area: Locator) {
  return area.evaluate((el) =>
    ["::before", "::after"].map((pseudo) => {
      const s = getComputedStyle(el, pseudo);
      return {
        content: s.content,
        position: s.position,
        opacity: s.opacity,
        width: parseFloat(s.width),
        right: s.right,
        left: s.left,
        top: s.top,
        bottom: s.bottom,
        transform: s.transform,
        pointerEvents: s.pointerEvents,
        mask: s.maskImage,
      };
    }),
  );
}

for (const viewport of [
  { width: 1700, height: 1100 },
  { width: 1440, height: 1000 },
  { width: 1366, height: 900 },
  { width: 1024, height: 1000 },
  { width: 768, height: 1024 },
  { width: 375, height: 812 },
]) {
  test(`one shared homepage pair at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/ar`);
    await page.evaluate(() => document.fonts.ready);
    const area = page.locator('[data-brand-watermarks="home-ivory"]').first();
    await expect(area.locator("#home-categories")).toHaveCount(1);
    await expect(area.locator("#home-products")).toHaveCount(1);
    await expect(area.locator("[data-brand-watermarks]")).toHaveCount(0);
    expect(
      (await pair(page.locator("#main"))).every((p) => p.content === "none"),
    ).toBe(true);
    const birds = await pair(area);
    for (const bird of birds) {
      expect(bird.content).toBe('""');
      expect(bird.position).toBe("absolute");
      expect(bird.opacity).toBe("0.075");
      expect(bird.pointerEvents).toBe("none");
      expect(bird.transform).toBe("none");
      expect(bird.mask).toContain("/brand/bird-mask.png");
      expect(bird.width).toBeGreaterThanOrEqual(64);
    }
    // Neither watermark may touch a visible category/product card. Check the
    // actual rendered rectangles, including the strip's overflow clipping.
    const clearance = await area.evaluate((el) => {
      const areaRect = el.getBoundingClientRect();
      const birds = ["::before", "::after"].map((pseudo, index) => {
        const s = getComputedStyle(el, pseudo);
        const width = parseFloat(s.width);
        const height = parseFloat(s.height);
        const left =
          index === 0
            ? areaRect.right - parseFloat(s.right) - width
            : areaRect.left + parseFloat(s.left);
        const top =
          index === 0
            ? areaRect.top + parseFloat(s.top)
            : areaRect.bottom - parseFloat(s.bottom) - height;
        return { left, top, right: left + width, bottom: top + height };
      });
      const cards = Array.from(
        el.querySelectorAll(".home-category-card, .product-card"),
      )
        .map((card) => {
          const rect = card.getBoundingClientRect();
          const clip = card.closest(".strip-track")?.getBoundingClientRect();
          return {
            left: Math.max(rect.left, clip?.left ?? rect.left),
            right: Math.min(rect.right, clip?.right ?? rect.right),
            top: rect.top,
            bottom: rect.bottom,
          };
        })
        .filter((rect) => rect.right > rect.left);
      return Math.min(
        ...birds.flatMap((bird) =>
          cards.map((card) =>
            Math.max(
              card.left - bird.right,
              bird.left - card.right,
              card.top - bird.bottom,
              bird.top - card.bottom,
            ),
          ),
        ),
      );
    });
    expect(clearance).toBeGreaterThanOrEqual(16);
    await expect(
      page.locator(
        ".home-hero [data-brand-watermarks], .site-header [data-brand-watermarks], .product-card[data-brand-watermarks]",
      ),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // Photograph/card pixels remain painted above the watermark; controls still work.
    await page.locator(".strip-arrow.next").click();
    await expect
      .poll(() =>
        page.locator(".strip-track").evaluate((el) => Math.abs(el.scrollLeft)),
      )
      .toBeGreaterThan(0);
    await area.screenshot({
      path: test.info().outputPath(`home-${viewport.width}.png`),
    });
  });
}

test("catalog lower bird follows changing content height; controls and floating contact stay usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/ar/products`);
  const area = page.locator("#main");
  expect((await pair(area)).filter((p) => p.content === '""')).toHaveLength(2);
  const before = (await area.boundingBox())!;
  await page.locator(".search-field input").fill("no-product-with-this-name");
  await expect(page.locator(".catalog-grid .product-card")).toHaveCount(0);
  const after = (await area.boundingBox())!;
  expect(after.height).toBeLessThan(before.height);
  expect((await pair(area))[1].bottom).toBe("16px");
  await page.locator(".search-field input").clear();
  await expect(
    page.locator(".catalog-grid .product-card").first(),
  ).toBeVisible();
  const contact = page.locator('a[href^="https://wa.me/"]').first();
  if (await contact.count()) await contact.click({ trial: true });
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await pair(area))[1].bottom).toBe("12px");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto(`${base}/ar/contact`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: test.info().outputPath("contact-mobile.png") });
});

test("staff Arabic and English use the same physical corners and delegate to the dashboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  expect(
    (
      await page.request.post(`${base}/api/preview-session`, {
        headers: { Origin: base },
        data: { role: "SUPER_ADMIN" },
      })
    ).ok(),
  ).toBe(true);
  await page.goto(`${base}/kent_admin`);
  const dashboard = page.locator('[data-brand-watermarks="admin-dashboard"]');
  await expect(dashboard).toBeVisible();
  // The figures load after the page appears; measure once they are in.
  await expect(page.getByText("جارٍ التحميل…")).toHaveCount(0);
  expect(
    (await pair(page.locator(".admin-main"))).every(
      (p) => p.content === "none",
    ),
  ).toBe(true);
  const arabic = await pair(dashboard);
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator(".admin-app")).toHaveAttribute("dir", "ltr");
  // The anchored corners (top/right of the first bird, bottom/left of the
  // second) must match; the opposite offsets follow the dashboard's height,
  // which changes when English text wraps differently.
  const anchored = (birds: Awaited<ReturnType<typeof pair>>) =>
    birds.map(({ top, bottom, ...rest }, i) =>
      i === 0 ? { ...rest, top } : { ...rest, bottom },
    );
  expect(anchored(await pair(dashboard))).toEqual(anchored(arabic));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: test.info().outputPath("admin-english.png") });
});

test("photographic staff login stays clear; old English public URLs still redirect", async ({
  page,
}) => {
  await page.goto(`${base}/kent_admin`);
  await expect(page.locator("[data-brand-watermarks]")).toHaveCount(0);
  await page.goto(`${base}/en/contact`);
  await expect(page).toHaveURL(`${base}/ar/contact`);
  expect(
    (await pair(page.locator("#main"))).filter((p) => p.content === '""'),
  ).toHaveLength(2);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: test.info().outputPath("contact-desktop.png"),
  });
});
