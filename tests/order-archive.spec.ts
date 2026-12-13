import { test, expect, type APIRequestContext } from "@playwright/test";
import { base } from "./support/isolated";

// Delivered or returned orders: archived from the staff list and brought back.
// Sales, stock and the customer's view stay as they were. Runs on the isolated
// fixture; the product it creates is soft-deleted at the end.
const headers = { Origin: base };
const role = async (request: APIRequestContext, name: string) =>
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers,
        data: { role: name },
      })
    ).ok(),
  ).toBeTruthy();

test("Super Admin archives a delivered order and restores it", async ({
  browser,
  page,
}) => {
  test.setTimeout(150000);
  const stamp = Date.now();
  const handle = `qa-archive-${stamp}`;
  const admin = await browser.newContext();
  const staffPage = await admin.newPage();
  await role(staffPage.request, "SUPER_ADMIN");
  const product = await staffPage.request.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: "طقم اختبار الأرشفة", en: "" },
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
  expect(product.status()).toBe(200);
  const productId = (await product.json()).id as string;
  try {
    expect(
      (
        await page.request.post(`${base}/api/account/register`, {
          headers,
          data: {
            firstName: "عميل الأرشفة",
            email: `qa-archive-${stamp}@example.com`,
            password: "Kent-Archive-Test-2026",
          },
        })
      ).status(),
    ).toBe(201);
    const created = await page.request.post(`${base}/api/checkout`, {
      headers,
      data: {
        items: [{ variantId: `local_${handle}`, quantity: 1 }],
        paymentMethod: "cod",
        address: {
          name: "عميل الأرشفة",
          phone: "01012345678",
          line1: "عنوان اختبار",
          city: "مدينة اختبار",
          governorate: "القاهرة",
        },
      },
    });
    expect(created.status()).toBe(201);
    const { order } = await created.json();
    const number = order.number as number;
    const orderApi = `${base}/api/admin/orders/${number}`;

    // An open order offers delete, not archive; the server refuses archiving.
    await staffPage.goto(`${base}/kent_admin?section=orders`);
    const row = staffPage.getByRole("row").filter({ hasText: `#${number}` });
    await expect(
      row.getByRole("button", { name: `حذف الطلب #${number}` }),
    ).toBeVisible();
    await expect(
      row.getByRole("button", { name: `أرشفة الطلب #${number}` }),
    ).toHaveCount(0);
    const early = await staffPage.request.post(orderApi, {
      headers,
      data: { action: "archive", archive: true },
    });
    expect(early.status()).toBe(409);

    for (const status of ["confirmed", "preparing", "shipped", "delivered"]) {
      const current = (await (await staffPage.request.get(orderApi)).json())
        .order;
      expect(
        (
          await staffPage.request.post(orderApi, {
            headers,
            data: { action: "status", status, version: current.version },
          })
        ).ok(),
      ).toBeTruthy();
    }

    // Delivered: archive instead of delete.
    await staffPage.reload();
    await expect(
      row.getByRole("button", { name: `حذف الطلب #${number}` }),
    ).toHaveCount(0);
    await row.getByRole("button", { name: `أرشفة الطلب #${number}` }).click();
    await expect(staffPage.getByText("نُقل الطلب إلى المؤرشفة")).toBeVisible();
    await expect(row).toHaveCount(0);

    // The archive tab lists it, with a way back.
    await staffPage.getByRole("tab", { name: /المؤرشفة/ }).click();
    await expect(row).toBeVisible();
    await staffPage.screenshot({
      path: test.info().outputPath("orders-archive-ar.png"),
    });
    await row
      .getByRole("button", { name: `إرجاع الطلب #${number} إلى القائمة` })
      .click();
    await expect(
      staffPage.getByText("أُعيد الطلب إلى قائمة الطلبات"),
    ).toBeVisible();
    await expect(row).toHaveCount(0);
    await staffPage.getByRole("tab", { name: /الكل/ }).click();
    await expect(row).toBeVisible();

    // The customer's order did not change.
    const mine = await page.request.get(`${base}/api/account/orders/${number}`);
    expect((await mine.json()).order.status).toBe("delivered");

    // Admins without the delete right see no actions column and cannot archive.
    await role(staffPage.request, "ADMIN");
    const refused = await staffPage.request.post(orderApi, {
      headers,
      data: { action: "archive", archive: true },
    });
    expect(refused.status()).toBe(403);
  } finally {
    await role(staffPage.request, "SUPER_ADMIN");
    await staffPage.request.post(`${base}/api/admin/products`, {
      headers,
      data: { id: productId, action: "delete" },
    });
    await admin.close();
  }
});
