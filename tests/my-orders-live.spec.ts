import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

// My orders follows staff changes while it is open, without a reload. Runs
// on the isolated fixture; the product it creates is soft-deleted at the end.
const headers = { Origin: base };

test("an open My orders page shows a staff status change by itself", async ({
  page,
  playwright,
}) => {
  test.setTimeout(120000);
  const handle = `qa-live-${Date.now()}`;
  const staff = await playwright.request.newContext();
  await staff.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "SUPER_ADMIN" },
  });
  const created = await staff.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: "طقم اختبار التحديث", en: "" },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: `local_${handle}`,
          sku: "",
          price: 2500,
          inventory: 3,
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
        limit: 30,
        charge: 0,
        preparation: { ar: "", en: "" },
      },
    },
  });
  expect(created.status()).toBe(200);
  const productId = (await created.json()).id as string;
  try {
    expect(
      (
        await page.request.post(`${base}/api/account/register`, {
          headers,
          data: {
            firstName: "عميل التحديث",
            email: `${handle}@example.com`,
            password: "Kent-Live-Test-2026",
          },
        })
      ).status(),
    ).toBe(201);
    const placed = await page.request.post(`${base}/api/checkout`, {
      headers,
      data: {
        items: [{ variantId: `local_${handle}`, quantity: 1 }],
        paymentMethod: "cod",
        address: {
          name: "عميل التحديث",
          phone: "01012345678",
          line1: "عنوان اختبار",
          city: "مدينة اختبار",
          governorate: "القاهرة",
        },
      },
    });
    expect(placed.status()).toBe(201);
    const { order } = await placed.json();

    await page.goto(`${base}/ar/account/orders`);
    const card = page
      .locator("details")
      .filter({ hasText: `طلب #${order.number}` });
    const status = card.locator("summary");
    await expect(status).toContainText("قيد المراجعة");

    // Staff confirm it; the open page shows it without a reload.
    const confirmed = await staff.post(
      `${base}/api/admin/orders/${order.number}`,
      {
        headers,
        data: { action: "status", status: "confirmed", version: order.version },
      },
    );
    expect(confirmed.ok()).toBeTruthy();
    await expect(status).toContainText("تم التأكيد", { timeout: 15000 });
  } finally {
    await staff.post(`${base}/api/admin/products`, {
      headers,
      data: { id: productId, action: "delete" },
    });
    await staff.dispose();
  }
});
