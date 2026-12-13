import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { manage } from "./support/backend";
import { base, testPaymobHmac } from "./support/isolated";

test("Paymob confirmation updates the customer receipt and alerts staff with the order number", async ({
  browser,
  page,
}) => {
  const email = `paymob-fixture-${Date.now()}@example.com`;
  const headers = { Origin: base };
  const customer = await browser.newContext();
  try {
    const register = await customer.request.post(`${base}/api/account/register`, {
      headers,
      data: { email, firstName: "Paymob", password: "Kent-Paymob-Test-2026!" },
    });
    expect(register.status()).toBe(201);

    // Construct a reserved checkout on the isolated DB. No merchant account or
    // network call to Paymob is involved in this browser test.
    const number = Number(manage(
      "shell", "-c",
      [
        "from datetime import timedelta",
        "from django.utils import timezone",
        "from commerce.models import Customer, Order, Payment, PaymobCheckout",
        "from commerce.services import next_number",
        `customer = Customer.objects.get(email=${JSON.stringify(email)})`,
        "address = dict(name='Paymob', phone='01000000000', line1='Main street', line2='', city='Cairo', governorate='القاهرة', country='EG')",
        "order = Order.objects.create(number=next_number(), customer=customer, status='awaiting_payment', payment_method='paymob_card', subtotal=100, total=100, shipping_address=address, placed_at=timezone.now())",
        "PaymobCheckout.objects.create(order=order, provider_order_id=84000, integration_ids=[84001], client_secret='test', expires_at=timezone.now() + timedelta(minutes=15))",
        "Payment.objects.create(order=order, method='paymob_card', amount=100, created_at=timezone.now())",
        "print(order.number)",
      ].join("\n"),
    ).trim().split(/\s+/).at(-1));
    expect(number).toBeGreaterThan(0);

    const shopper = await customer.newPage();
    await shopper.goto(`${base}/api/paymob/return/${number}?success=true`);
    await expect(shopper).toHaveURL(`${base}/ar/order-confirmation?number=${number}&paymob=return`);
    await expect(shopper.getByRole("heading", { name: "بانتظار تأكيد الدفع" })).toBeVisible();

    await page.request.post(`${base}/api/preview-session`, {
      headers, data: { role: "ADMIN" },
    });
    const baseline = page.waitForResponse((r) => r.url().endsWith("/api/admin/payments?alerts=1") && r.ok());
    await page.goto(`${base}/kent_admin?section=payments`);
    await baseline;
    await expect(page.getByRole("heading", { name: "المدفوعات" })).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: `#${number}` });
    await expect(row).toContainText("بانتظار الدفع");

    const created = "2026-12-13T12:30:00.000000";
    const obj = {
      amount_cents: 10000, created_at: created, currency: "EGP", error_occured: false,
      has_parent_transaction: false, id: 84002, integration_id: 84001, is_3d_secure: true,
      is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true,
      is_voided: false, order: { id: 84000 }, owner: 84003, pending: false,
      source_data: { pan: "1234", sub_type: "Visa", type: "card" }, success: true,
    };
    const signature = createHmac("sha512", testPaymobHmac)
      .update([10000, created, "EGP", false, false, 84002, 84001, true, false,
        false, false, true, false, 84000, 84003, false, "1234", "Visa", "card", true].join(""))
      .digest("hex");
    const webhook = await page.request.post(`${base}/api/paymob/webhook?hmac=${signature}`, {
      data: { type: "TRANSACTION", obj },
    });
    expect(webhook.status(), await webhook.text()).toBe(200);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const notice = page.getByRole("status").filter({ hasText: `تم دفع الطلب #${number}` });
    await expect(notice).toBeVisible();
    await expect(row).toContainText("مدفوع");
    await expect(row).toContainText("84002");
    await expect(shopper.getByRole("heading", { name: "تم الدفع بنجاح" })).toBeVisible({ timeout: 15000 });
    await notice.getByRole("button", { name: "فتح الطلب" }).click();
    await expect(page.getByRole("dialog").filter({ hasText: `#${number}` })).toBeVisible();
  } finally {
    await customer.close();
  }
});
