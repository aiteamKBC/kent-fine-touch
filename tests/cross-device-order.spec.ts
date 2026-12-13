import { test, expect, type APIRequestContext } from "@playwright/test";
import type { AdminProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";

// A customer orders on one device, signs in with the same email on another,
// and edits and cancels the order there. Isolated runtime only.
const headers = { Origin: base };
const password = "Kent-Two-Devices-2026";
const address = {
  name: "جهازين تجربة",
  phone: "01012345678",
  line1: "12 شارع البحر",
  city: "طنطا",
  governorate: "الغربية",
};
type MyOrder = {
  status: string;
  version: string;
  selfService: { edit: boolean; cancel: boolean };
  cancelledBy: string | null;
};

const myOrder = async (request: APIRequestContext, number: number) =>
  (await (await request.get(`${base}/api/account/orders/${number}`)).json())
    .order as MyOrder;

test("an order placed on one device is edited and cancelled from another", async ({
  browser,
  playwright,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const email = `qa-devices-${stamp}@example.com`;

  // A product with stock to buy.
  const staff = await playwright.request.newContext();
  expect(
    (
      await staff.post(`${base}/api/preview-session`, {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  const products = (
    (await (await staff.get(`${base}/api/admin/products`)).json()) as {
      products: AdminProduct[];
    }
  ).products;
  const variant = products
    .filter((p) => p.status === "Active")
    .flatMap((p) => p.variants)
    .find((v) => v.tracker && v.inventory > 2 && !v.incomplete);
  expect(variant, "a variant with stock").toBeTruthy();
  const stock = async () =>
    (
      (await (await staff.get(`${base}/api/admin/products`)).json()) as {
        products: AdminProduct[];
      }
    ).products
      .flatMap((p) => p.variants)
      .find((v) => v.id === variant!.id)!.inventory;
  const before = await stock();

  // Device 1 (phone): register and order.
  const phone = await browser.newContext();
  expect(
    (
      await phone.request.post(`${base}/api/account/register`, {
        headers,
        data: { email, password, firstName: "جهازين", lastName: "تجربة" },
      })
    ).status(),
  ).toBe(201);
  const placed = await phone.request.post(`${base}/api/checkout`, {
    headers,
    data: {
      items: [{ variantId: variant!.id, quantity: 1, personalization: {} }],
      address,
      saveAddress: false,
      paymentMethod: "cod",
      idempotencyKey: crypto.randomUUID(),
    },
  });
  expect(placed.status(), await placed.text()).toBe(201);
  const number = (await placed.json()).order.number as number;
  expect(await stock()).toBe(before - 1);

  // Device 2 (laptop): the same email and password.
  const laptop = await browser.newContext();
  expect(
    (
      await laptop.request.post(`${base}/api/account/login`, {
        headers,
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
  const seen = await myOrder(laptop.request, number);
  expect(seen.status).toBe("pending");
  expect(seen.selfService).toEqual({ edit: true, cancel: true });

  // Edit the delivery address from the laptop.
  const edited = await laptop.request.post(
    `${base}/api/account/orders/${number}`,
    {
      headers,
      data: {
        action: "edit",
        version: seen.version,
        address: { ...address, line1: "20 شارع الجيش" },
      },
    },
  );
  expect(edited.status(), await edited.text()).toBe(200);

  // Staff already have the orders list open; it must update by itself.
  const office = await browser.newContext();
  const adminPage = await office.newPage();
  expect(
    (
      await adminPage.request.post(`${base}/api/preview-session`, {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  await adminPage.goto(`${base}/kent_admin?section=orders`);
  const adminRow = adminPage.locator("tr", { hasText: `#${number}` });
  await expect(adminRow).toContainText("قيد المراجعة");

  // Cancel from the laptop, in the browser.
  const page = await laptop.newPage();
  await page.goto(`${base}/ar/account/orders`);
  await page.getByText(`طلب #${number}`).click();
  await page.getByRole("button", { name: "إلغاء الطلب", exact: true }).click();
  await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(
    page.getByRole("status").getByText("تم إلغاء الطلب."),
  ).toBeVisible();

  // The open admin list shows who cancelled, without a reload.
  await expect(adminRow).toContainText("ملغي بواسطة العميل", {
    timeout: 15000,
  });
  await adminPage.screenshot({
    path: test.info().outputPath("admin-cancelled-by-customer.png"),
  });

  // The phone sees the same: cancelled by the customer, stock back once.
  const onPhone = await myOrder(phone.request, number);
  expect(onPhone.status).toBe("cancelled");
  expect(onPhone.cancelledBy).toBe("customer");
  expect(await stock()).toBe(before);

  await Promise.all([
    phone.close(),
    laptop.close(),
    office.close(),
    staff.dispose(),
  ]);
});
