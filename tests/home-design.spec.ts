import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

test("approved homepage: real data, EGP prices and no unapproved claims", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/ar`);
  await expect(page.locator(".home-hero h1")).toHaveText(
    "أناقة تكتمل على مكتبك",
  );
  // The approved design photograph, loaded and with no slider controls.
  const hero = page.locator(".home-hero .hero-image > img");
  await expect(hero).toHaveAttribute("src", "/home/hero-office-set.webp");
  await expect
    .poll(() =>
      hero.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]),
    )
    .toEqual([2560, 640]);
  await expect(page.locator(".home-hero-actions a.primary")).toHaveAttribute(
    "href",
    "/ar/products",
  );
  await expect(page.locator(".home-hero-actions a.ghost")).toHaveAttribute(
    "href",
    "/ar/category/office-sets",
  );
  await expect(page.locator(".home-hero-dots")).toHaveCount(0);
  await expect(page.locator(".home-category-card")).toHaveCount(3);
  // Office sets only, highest price first, ending with a "view more" link.
  const stripCards = page.locator(".product-strip .product-card");
  expect(await stripCards.count()).toBeGreaterThan(0);
  expect(await stripCards.count()).toBeLessThanOrEqual(8);
  await expect(page.locator(".product-strip .strip-more")).toHaveAttribute(
    "href",
    "/ar/category/office-sets",
  );
  await expect(page.locator(".home-more a")).toHaveAttribute(
    "href",
    "/ar/category/office-sets",
  );
  // EGP with Latin digits, as in the approved design.
  await expect(page.locator(".product-strip .price").first()).toHaveText(
    /^‏?[\d,]+\s?ج\.م\.‏?$/,
  );
  const body = await page.locator("main").innerText();
  for (const claim of [
    "توصيل",
    "شحن",
    "مثالية للإهداء",
    "جودة استثنائية",
    "مجموعات مميزة",
    "ر.س",
  ])
    expect(body).not.toContain(claim);

  const service = page.locator(".footer-service");
  await expect(service.getByRole("link")).toHaveCount(4);
  await expect(
    service.getByRole("link", { name: "01021990707" }),
  ).toHaveAttribute("href", "tel:+201021990707");
  await expect(
    service.getByRole("link", { name: "office@kentwnl.com" }),
  ).toHaveAttribute("href", "mailto:office@kentwnl.com");
  await expect(
    service.getByRole("link", { name: "الاستبدال والاسترجاع" }),
  ).toHaveAttribute("href", "/ar/returns");
  await expect(
    service.getByRole("link", { name: "تتبع الطلب" }),
  ).toHaveAttribute("href", "/ar/tracking");

  // The product strip is static: it moves only when the visitor asks.
  const track = page.locator(".strip-track");
  const before = await track.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(1500);
  expect(await track.evaluate((el) => el.scrollLeft)).toBe(before);
  await expect(page.locator(".strip-arrow.prev")).toBeDisabled();
  await page.locator(".strip-arrow.next").click();
  await expect
    .poll(() => track.evaluate((el) => Math.abs(el.scrollLeft)))
    .toBeGreaterThan(0);
});

test("header has one catalog entry, search and a footer without a newsletter", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/ar`);
  // Header search carries the query to the search page.
  const search = page.locator(".site-header .header-search input");
  await search.fill("فيلورا");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/ar\/search\?q=/);
  await expect(page.locator(".search-field input")).toHaveValue("فيلورا");
  await expect(page.locator(".product-card")).toHaveCount(1);
  const navigation = page.locator(".desktop-nav");
  await expect(
    navigation.getByRole("link", { name: "المنتجات" }),
  ).toHaveAttribute("href", "/ar/products");
  await expect(navigation.getByText("حسب الفئة", { exact: true })).toHaveCount(
    0,
  );
  await expect(navigation.locator('a[href*="/category/"]')).toHaveCount(0);
  // No mailing service, so the footer collects no emails; it offers the
  // real channels instead.
  const footer = page.locator(".footer-newsletter");
  await expect(footer.locator("input, form")).toHaveCount(0);
  await expect(
    footer.getByRole("heading", { name: "تواصل معنا" }),
  ).toBeVisible();
});

test("the Arabic homepage stays responsive and offers no language switch", async ({
  page,
}) => {
  await page
    .context()
    .addCookies([{ name: "kent-locale", value: "en", url: base }]);
  await page.goto(base);
  await expect(page).toHaveURL(`${base}/ar`);
  for (const [w, h, cardsPerView] of [
    [1440, 900, 4],
    [834, 1112, 3],
    [390, 844, 2],
    [320, 720, 2],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${base}/ar`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator(".site-footer .language")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Arabic ${w}px`,
    ).toBeTruthy();
    expect(
      await page.evaluate(
        () =>
          Array.from(document.images).filter(
            (i) => i.complete && !i.naturalWidth,
          ).length,
      ),
    ).toBe(0);
    const strip = page.locator(".product-strip");
    const track = strip.locator(".strip-track");
    const layout = await track.evaluate((el) => {
      const viewport = el.getBoundingClientRect();
      const cards = Array.from(el.querySelectorAll(".product-card"), (card) =>
        card.getBoundingClientRect(),
      );
      return {
        cardWidth: cards[0]?.width ?? 0,
        visibleCards: cards.filter(
          (card) =>
            card.left >= viewport.left - 1 && card.right <= viewport.right + 1,
        ).length,
      };
    });
    expect(layout.visibleCards, `Arabic ${w}px`).toBe(cardsPerView);
    expect(layout.cardWidth).toBeLessThanOrEqual(254);
    await expect(strip.locator(".product-visual img").first()).toHaveCSS(
      "object-fit",
      "contain",
    );
    const next = strip.locator(".strip-arrow.next");
    const arrowBox = (await next.boundingBox())!;
    const trackBox = (await track.boundingBox())!;
    if (w <= 640) {
      expect(arrowBox.y).toBeGreaterThanOrEqual(trackBox.y + trackBox.height);
      await next.click();
      await expect
        .poll(() => track.evaluate((el) => Math.abs(el.scrollLeft)))
        .toBeGreaterThan(0);
    } else {
      expect(arrowBox.x + arrowBox.width).toBeLessThan(trackBox.x);
    }
  }
  const menu = page.getByRole("button", { name: "القائمة", exact: true });
  const mobileNav = page.locator(".mobile-nav");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(mobileNav.locator('a[lang="en"], a[href^="/en"]')).toHaveCount(
    0,
  );
});

const prices = async (page: import("@playwright/test").Page, scope: string) =>
  (await page.locator(`${scope} .price`).allInnerTexts()).map((t) =>
    Number(t.replace(/[^\d]/g, "")),
  );

test("office sets strip, category and all-products pages default to highest price first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/ar`);
  const strip = await prices(page, ".product-strip");
  expect(strip).toEqual([...strip].sort((a, b) => b - a));
  for (const category of ["office-sets", "accessories", "crystal"]) {
    await page.goto(`${base}/ar/category/${category}`);
    await expect(page.locator("#sort")).toHaveValue("high");
    const listed = (await prices(page, ".catalog-grid")).filter((n) => n > 0);
    expect(listed).toEqual([...listed].sort((a, b) => b - a));
  }
  // The all-products page uses the same default.
  await page.goto(`${base}/ar/products`);
  await expect(page.locator("#sort")).toHaveValue("high");
  const all = (await prices(page, ".catalog-grid")).filter((n) => n > 0);
  expect(all).toEqual([...all].sort((a, b) => b - a));
});
