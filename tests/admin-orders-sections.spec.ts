import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

// An Admin with Orders but not Customers: the customer card shows the order's
// contact details only (no endless "loading", no button that cannot work).
// On the isolated fixture and test backend; the product made here is deleted.
const headers = { Origin: base };

test("an Admin without the Customers section gets a usable customer card", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const staffContext = await browser.newContext();
  const staff = staffContext.request;
  await staff.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  const handle = `qa-sections-${stamp}`;
  const made = await staff.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: `منتج ${handle}`, en: handle },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: `local_${handle}`,
          sku: "",
          price: 1500,
          inventory: 5,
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
  expect(made.status()).toBe(200);
  const productId = (await made.json()).id as string;
  const buyer = await browser.newContext();
  try {
    // A customer with an account places an order.
    const email = `qa-sections-${stamp}@example.com`;
    const registered = await buyer.request.post(`${base}/api/account/register`, {
      headers,
      data: {
        email,
        password: "Kent-Sections-Test-2026",
        firstName: "سارة",
        lastName: "أحمد",
      },
    });
    expect(registered.ok()).toBeTruthy();
    const order = await buyer.request.post(`${base}/api/checkout`, {
      headers,
      data: {
        items: [{ variantId: `local_${handle}`, quantity: 1 }],
        paymentMethod: "cod",
        idempotencyKey: `sections-${stamp}`,
        address: {
          name: "سارة أحمد",
          phone: "01012345678",
          line1: "15 شارع جامعة الدول العربية",
          line2: "",
          city: "المهندسين",
          governorate: "الجيزة",
        },
      },
    });
    expect(order.status()).toBe(201);
    const number = (await order.json()).order.number as number;

    // The dashboard as an Admin granted Orders only (Customers left out).
    const page = await staffContext.newPage();
    await page.route("**/api/staff/me", async (route) => {
      const real = await route.fetch();
      const body = await real.json();
      const access = body.staff ?? body.preview;
      access.permissions = access.permissions.filter(
        (p: string) => !p.startsWith("customers:"),
      );
      await route.fulfill({ response: real, json: body });
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${base}/kent_admin?section=orders`);
    const row = page.locator("tr", { hasText: `#${number}` });
    await row.getByRole("button", { name: "سارة أحمد" }).click();
    const card = page.getByRole("dialog", { name: "سارة أحمد" });
    await expect(card).toBeVisible();
    await expect(card).toContainText("01012345678");
    await expect(card.getByText("جارٍ التحميل…")).toHaveCount(0);
    await expect(card.getByRole("button", { name: /عرض العميل/ })).toHaveCount(0);
    await page.close();
  } finally {
    await staff.post(`${base}/api/admin/products`, {
      headers,
      data: { id: productId, action: "delete" },
    });
    await staffContext.close();
    await buyer.close();
  }
});
