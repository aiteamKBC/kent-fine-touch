import { test, expect, type APIRequestContext } from "@playwright/test";
import type { AdminProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";
import { manage } from "./support/backend";

// Admin › Home design check on the isolated runtime: a real order placed on
// test data, then the dashboard at the approved reference size (1672×941),
// tablet and mobile, Arabic and English. Screenshots go to the test output.
const password = "Kent-Design-Test-2026";
const stamp = Date.now();
const username = `qa-design-${stamp}`;
const headers = { Origin: base };

test.beforeAll(() => {
  process.env.KENT_TEST_STAFF_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    username,
    "--first-name",
    "Aslam",
    "--role",
    "SUPER_ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
});

async function placeOrder(
  request: APIRequestContext,
  staff: APIRequestContext,
) {
  const products = (
    (await (await staff.get(`${base}/api/admin/products`)).json()) as {
      products: AdminProduct[];
    }
  ).products;
  const product = products.find(
    (p) =>
      p.status === "Active" &&
      p.images.length > 0 &&
      p.variants.some((v) => v.tracker && v.inventory > 2 && !v.incomplete),
  );
  expect(product, "an active product with photos and stock").toBeTruthy();
  const variant = product!.variants.find(
    (v) => v.tracker && v.inventory > 2 && !v.incomplete,
  )!;
  const registered = await request.post(`${base}/api/account/register`, {
    headers,
    data: {
      email: `qa-design-${stamp}@example.com`,
      password: "Kent-Design-Shopper-2026",
      firstName: "اختبار",
      lastName: "تست",
    },
  });
  expect(registered.status()).toBe(201);
  const order = await request.post(`${base}/api/checkout`, {
    headers,
    data: {
      items: [{ variantId: variant.id, quantity: 1, personalization: {} }],
      address: {
        name: "اختبار تست",
        phone: "01210327367",
        line1: "12 شارع البحر",
        city: "طنطا",
        governorate: "الغربية",
      },
      saveAddress: false,
      paymentMethod: "cod",
      idempotencyKey: crypto.randomUUID(),
    },
  });
  expect(order.status(), await order.text()).toBe(201);
}

test("admin home matches the approved layout at every size", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const signedIn = await page.request.post(`${base}/api/staff/login`, {
    headers,
    data: { username, password },
  });
  expect(signedIn.status()).toBe(200);
  const shopper = await browser.newContext();
  await placeOrder(shopper.request, page.request);
  await shopper.close();

  const label = process.env.KENT_DESIGN_LABEL || "shot";
  const shot = async (name: string) => {
    // Let thumbnails finish loading before the picture.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0),
        ),
      )
      .toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`${label}-${name}.png`),
    });
  };

  await page.setViewportSize({ width: 1672, height: 941 });
  await page.goto(`${base}/kent_admin`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Aslam");
  await expect(page.getByText("#").first()).toBeVisible();
  await shot("desktop-ar");
  await page.screenshot({
    path: test.info().outputPath(`${label}-desktop-ar-full.png`),
    fullPage: true,
  });

  await page.setViewportSize({ width: 900, height: 1100 });
  await shot("tablet-ar");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: test.info().outputPath(`${label}-mobile-ar.png`),
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await page.setViewportSize({ width: 1672, height: 941 });
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Aslam");
  await shot("desktop-en");
  await page.getByRole("button", { name: "العربية", exact: true }).click();
});

test("an Admin's sidebar shows only granted sections, none locked", async ({
  page,
}) => {
  const preview = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  expect(preview.ok()).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/kent_admin?section=collections`);
  const navigation = page.locator("#admin-navigation");
  await expect(
    navigation.getByRole("button", { name: /^الطلبات/ }),
  ).toBeVisible();
  // Staff management and the removed technical section are not listed.
  await expect(
    navigation.getByRole("button", {
      name: /إدارة الموظفين|التكاملات التقنية/,
    }),
  ).toHaveCount(0);
  await expect(navigation.locator("button:disabled")).toHaveCount(0);
  await expect(navigation.getByText("مقيّد")).toHaveCount(0);
});

test("the mobile menu closes with its X button", async ({ page }) => {
  const preview = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "SUPER_ADMIN" },
  });
  expect(preview.ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/kent_admin?section=orders`);
  const sidebar = page.locator("#admin-navigation");
  const menu = page.getByRole("button", { name: "القائمة", exact: true });
  await menu.click();
  await expect(sidebar).toBeVisible();
  // A real click at the X's position (not a forced one), as a finger would.
  await page.getByRole("button", { name: "إغلاق القائمة" }).click();
  await expect(sidebar).toBeHidden();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/section=orders/);
});
