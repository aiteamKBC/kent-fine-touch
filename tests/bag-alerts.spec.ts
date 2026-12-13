import { test, expect, type APIRequestContext } from "@playwright/test";
import { base } from "./support/isolated";

// Saved bag and wishlist across devices, and the admin's new-order alert,
// on the isolated fixture and test backend.
const headers = { Origin: base };
const password = "Kent-Bag-Test-2026";

async function createProduct(
  staff: APIRequestContext,
  handle: string,
  title: string,
) {
  const r = await staff.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: title, en: title },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: `local_${handle}`,
          sku: "",
          price: 3000,
          inventory: 10,
          tracker: "local",
          policy: "deny",
          options: [],
          image: "",
          incomplete: false,
        },
      ],
      attributes: {},
      customization: {
        enabled: false,
        name: false,
        text: false,
        logo: false,
        instructions: false,
        limit: 40,
        charge: 0,
        preparation: { ar: "", en: "" },
      },
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).id as string;
}
const bagCount = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("kent-cart") || "[]").length,
  );

test("a signed-in customer's bag follows them to another device", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const stamp = Date.now();
  const staffContext = await browser.newContext();
  const staff = staffContext.request;
  await staff.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  const first = `qa-bag-one-${stamp}`;
  const second = `qa-bag-two-${stamp}`;
  const ids = [
    await createProduct(staff, first, `Bag test one ${stamp}`),
    await createProduct(staff, second, `Bag test two ${stamp}`),
  ];
  const email = `qa-bag-${stamp}@example.com`;
  const laptop = await (await browser.newContext()).newPage();
  const phone = await (await browser.newContext()).newPage();
  try {
    // Laptop: a guest bag, then an account is created.
    await laptop.goto(`${base}/ar/product/${first}`);
    await laptop
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    await expect.poll(() => bagCount(laptop)).toBe(1);
    await laptop.goto(`${base}/ar/register`);
    const form = laptop.locator(".auth-panel");
    await form.getByLabel("الاسم الأول").fill("Mona");
    await form.getByLabel("البريد الإلكتروني").fill(email);
    await form.getByLabel("كلمة المرور", { exact: true }).fill(password);
    await form.getByRole("button", { name: "إنشاء حساب" }).click();
    await expect(laptop).toHaveURL(/\/ar\/account$/);
    await expect
      .poll(
        async () =>
          (await (await laptop.request.get(`${base}/api/account/bag`)).json())
            .cart.length,
      )
      .toBe(1);

    // Phone: a different guest bag; signing in joins both.
    await phone.goto(`${base}/ar/product/${second}`);
    await phone
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    await expect.poll(() => bagCount(phone)).toBe(1);
    await phone.goto(`${base}/ar/login`);
    await phone
      .locator(".auth-panel")
      .getByLabel("البريد الإلكتروني")
      .fill(email);
    await phone
      .locator(".auth-panel")
      .getByLabel("كلمة المرور", { exact: true })
      .fill(password);
    await phone
      .locator(".auth-panel")
      .getByRole("button", { name: "تسجيل الدخول" })
      .click();
    await expect(phone).toHaveURL(/\/ar\/account$/);
    await phone.goto(`${base}/ar/cart`);
    await expect(phone.locator(".cart-line")).toHaveCount(2);
    await expect(phone.getByText(`Bag test one ${stamp}`)).toBeVisible();

    // Back on the laptop, the next visit shows the joined bag.
    await expect
      .poll(
        async () =>
          (await (await laptop.request.get(`${base}/api/account/bag`)).json())
            .cart.length,
      )
      .toBe(2);
    await laptop.goto(`${base}/ar/cart`);
    await expect(laptop.locator(".cart-line")).toHaveCount(2);
    const summary = laptop.locator(".cart-page .summary");
    const checkout = summary.getByRole("link", { name: "إتمام الطلب" });
    const whatsapp = laptop.getByRole("link", {
      name: "تواصل معنا عبر واتساب",
    });
    await expect(checkout).toHaveAttribute("href", "/ar/checkout");
    const footer = laptop.getByRole("contentinfo");
    for (const width of [1440, 390]) {
      await laptop.setViewportSize({
        width,
        height: width === 1440 ? 1200 : 900,
      });
      const lastItem = await laptop.locator(".cart-line").last().boundingBox();
      const totals = await summary.boundingBox();
      expect(totals!.y).toBeGreaterThanOrEqual(lastItem!.y + lastItem!.height);
      expect(totals!.width).toBeCloseTo(lastItem!.width, 0);
      expect(totals!.width).toBeLessThanOrEqual(720);
      const gapBelowFooter = await footer.evaluate((element) => {
        const bottom = element.getBoundingClientRect().bottom + window.scrollY;
        return (
          Math.max(window.innerHeight, document.documentElement.scrollHeight) -
          bottom
        );
      });
      expect(gapBelowFooter).toBeCloseTo(0, 0);
      const dock = await whatsapp
        .boundingBox({ timeout: 500 })
        .catch(() => null);
      if (dock)
        expect((await checkout.boundingBox())!.x).toBeGreaterThan(
          dock.x + dock.width,
        );
      expect(
        await laptop.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await laptop
      .getByRole("button", { name: /^زيادة الكمية/ })
      .first()
      .click();
    await expect(summary.locator("strong")).toContainText("9,000");
    await laptop
      .getByRole("button", { name: /^تقليل الكمية/ })
      .first()
      .click();
    await expect(summary.locator("strong")).toContainText("6,000");

    // Removing a line on one device removes it from the account.
    await laptop.getByRole("button", { name: "إزالة" }).first().click();
    await expect
      .poll(
        async () =>
          (await (await laptop.request.get(`${base}/api/account/bag`)).json())
            .cart.length,
      )
      .toBe(1);

    // Signing out leaves nothing on the (possibly shared) phone; the account keeps it.
    await phone.goto(`${base}/ar/account`);
    await phone.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(phone).toHaveURL(/\/ar\/login/);
    await expect.poll(() => bagCount(phone)).toBe(0);
    expect(
      (await (await laptop.request.get(`${base}/api/account/bag`)).json()).cart,
    ).toHaveLength(1);
    // Signed-out visitors have no account bag.
    expect((await phone.request.get(`${base}/api/account/bag`)).status()).toBe(
      401,
    );
  } finally {
    for (const id of ids)
      await staff.post(`${base}/api/admin/products`, {
        headers,
        data: { id, action: "delete" },
      });
    await staffContext.close();
    await laptop.context().close();
    await phone.context().close();
  }
});

test("staff see a badge and a message when a new order arrives", async ({
  browser,
  page,
}) => {
  test.setTimeout(150000);
  const stamp = Date.now();
  await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  const handle = `qa-alert-${stamp}`;
  const id = await createProduct(page.request, handle, `Alert test ${stamp}`);
  const customer = await browser.newContext();
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const firstCheck = page.waitForResponse((r) =>
      r.url().endsWith("/api/admin/orders/summary"),
    );
    await page.goto(`${base}/kent_admin`);
    const orders = page
      .locator(".admin-sidebar nav")
      .getByRole("button", { name: /الطلبات/ });
    await expect(orders).toBeVisible();
    // Wait for the first check, then read the current badge (none = 0).
    await firstCheck;
    const badge = orders.locator(".nav-badge");
    const before = (await badge.count())
      ? Number(await badge.textContent())
      : 0;

    // A customer orders meanwhile.
    expect(
      (
        await customer.request.post(`${base}/api/account/register`, {
          headers,
          data: {
            firstName: "Alert",
            email: `qa-alert-${stamp}@example.com`,
            password,
          },
        })
      ).status(),
    ).toBe(201);
    const placed = await customer.request.post(`${base}/api/checkout`, {
      headers,
      data: {
        items: [
          { variantId: `local_${handle}`, quantity: 1, personalization: {} },
        ],
        address: {
          name: "Alert",
          phone: "01000000000",
          line1: "Street 1",
          city: "Nasr City",
          governorate: "القاهرة",
        },
        paymentMethod: "cod",
      },
    });
    expect(placed.status()).toBe(201);
    const number = (await placed.json()).order.number;

    // Returning to the tab checks at once (otherwise every 10 seconds).
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(page.getByRole("status")).toContainText(`طلب جديد #${number}`);
    await expect(orders.locator(".nav-badge")).toHaveText(String(before + 1));
    await expect
      .poll(() => page.title())
      .toMatch(new RegExp(`^\\(${before + 1}\\) `));
    await page.screenshot({
      path: test.info().outputPath("admin-new-order-alert.png"),
    });

    // The bell: the alert sound is on by default; browser notifications
    // are turned on from the same panel.
    await page.getByRole("button", { name: "تنبيهات الطلبات" }).click();
    await expect(
      page.getByRole("switch", { name: "صوت التنبيه" }),
    ).toHaveAttribute("aria-checked", "true");
    // Each alert has its own on/off switch.
    const sound = page.getByRole("switch", { name: "صوت التنبيه" });
    await sound.click();
    await expect(sound).toHaveAttribute("aria-checked", "false");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByRole("switch", { name: "إشعارات المتصفح" }),
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("admin-order-alerts-panel.png"),
    });
    await page.keyboard.press("Escape");
    await expect(page.getByText("إشعارات المتصفح")).toHaveCount(0);

    // "Open order" in the message opens that order.
    await page.getByRole("button", { name: "فتح الطلب", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: `طلب #${number}` }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "فتح الطلب", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    // The open orders list refreshes by itself; confirming clears the badge.
    await orders.click();
    await expect(
      page.getByRole("button", { name: `#${number}`, exact: true }),
    ).toBeVisible();
    await page.request.post(`${base}/api/admin/orders/${number}`, {
      headers,
      data: { action: "status", status: "confirmed" },
    });
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    if (before === 0) await expect(orders.locator(".nav-badge")).toHaveCount(0);
    else await expect(orders.locator(".nav-badge")).toHaveText(String(before));
  } finally {
    await page.request.post(`${base}/api/admin/products`, {
      headers,
      data: { id, action: "delete" },
    });
    await customer.close();
  }
});
