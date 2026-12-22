import { test, expect, type Page } from "@playwright/test";
import { base } from "./support/isolated";
import { manage } from "./support/backend";

// Grey placeholders while data loads: on the storefront between pages, and
// in the dashboard sections. The data is held back on purpose so the
// placeholders stay long enough to check.
const password = "Kent-Skeleton-Test-2026";
const username = `qa-skeleton-${Date.now()}`;

test.beforeAll(() => {
  process.env.KENT_TEST_STAFF_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    username,
    "--first-name",
    "سامي",
    "--role",
    "SUPER_ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
});

const hold = (page: Page, pattern: string, ms: number) =>
  page.route(pattern, async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue();
  });

test("the store shows a page-shaped placeholder while the next page loads", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`${base}/ar/about`);
  await expect(page.locator("main h1").first()).toBeVisible();

  // Listing: cards in the real grid, then the real products replace them.
  await hold(page, "**/api/storefront/catalog", 1500);
  await page.locator('main a[href="/ar/products"], header a[href="/ar/products"]').first().click();
  const skeleton = page.locator(".page-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(skeleton.locator(".catalog-grid .skeleton-card")).toHaveCount(8);
  await expect(skeleton.getByRole("status")).toHaveText("جارٍ تحميل الصفحة…");
  await page.screenshot({ path: test.info().outputPath("store-catalog-skeleton.png") });
  await expect(skeleton).toHaveCount(0);
  await expect(page.locator(".catalog-grid .product-card").first()).toBeVisible();
  await expect(page).toHaveURL(/\/ar\/products$/);

  // Product page.
  await hold(page, "**/api/storefront/products/**", 1500);
  await page.locator(".catalog-grid .product-card a").first().click();
  await expect(skeleton.locator(".skeleton-detail")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("store-product-skeleton.png") });
  await expect(skeleton).toHaveCount(0);
  await expect(page).toHaveURL(/\/ar\/product\//);

  // A quick move shows no placeholder at all.
  await page.unroute("**/api/storefront/catalog");
  let flashed = false;
  await page.exposeFunction("kftSawSkeleton", () => (flashed = true));
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector(".page-skeleton"))
        (window as unknown as { kftSawSkeleton: () => void }).kftSawSkeleton();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/ar\/products$/);
  await expect(page.locator(".catalog-grid .product-card").first()).toBeVisible();
  expect(flashed).toBe(false);

  // Into a product page the wait is longer, so a normal load keeps the card
  // on screen and its photo can grow into the product page.
  await page.unroute("**/api/storefront/products/**");
  await hold(page, "**/api/storefront/products/**", 300);
  await page.locator(".catalog-grid .product-card a").first().click();
  await expect(page).toHaveURL(/\/ar\/product\//);
  await expect(page.locator("main h1").first()).toBeVisible();
  expect(flashed).toBe(false);
});

test("dashboard sections show placeholders instead of a loading line", async ({ page }) => {
  test.setTimeout(120000);
  const signedIn = await page.request.post(`${base}/api/staff/login`, {
    headers: { Origin: base },
    data: { username, password },
  });
  expect(signedIn.status()).toBe(200);
  await page.setViewportSize({ width: 1366, height: 900 });
  await hold(page, "**/api/admin/orders**", 2000);
  await page.goto(`${base}/kent_admin`);
  const busy = page.locator('[role="status"][aria-busy="true"]');
  await expect(busy.first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("admin-home-skeleton.png") });
  await expect(busy).toHaveCount(0, { timeout: 15000 });

  // Customers that fail to load say so, instead of loading forever.
  await page.unroute("**/api/admin/orders**");
  await page.route("**/api/admin/customers", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto(`${base}/kent_admin?section=customers`);
  const failed = page.getByRole("alert").filter({ hasText: "تعذّر تحميل العملاء." });
  await expect(failed).toBeVisible();
  await expect(busy).toHaveCount(0);
  await page.unroute("**/api/admin/customers");
  await failed.getByRole("button", { name: "إعادة المحاولة" }).click();
  await expect(failed).toHaveCount(0);
  await expect(busy).toHaveCount(0);
});
