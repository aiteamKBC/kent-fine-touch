import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

// A customer who forgot their password asks on WhatsApp; staff set a new one
// from Admin › Customers. Isolated runtime only.
const headers = { Origin: base };

test("staff set a new password for a customer from the customers list", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const email = `qa-password-${stamp}@example.com`;
  const shopper = await browser.newContext();
  const registered = await shopper.request.post(
    `${base}/api/account/register`,
    {
      headers,
      data: {
        email,
        password: "Kent-Forgotten-2026",
        firstName: "نسيان",
        lastName: `تجربة ${stamp}`,
        phone: "01012345678",
      },
    },
  );
  expect(registered.status()).toBe(201);
  await shopper.close();
  const name = `نسيان تجربة ${stamp}`;

  // Admins have the button too (with the Customers section).
  const r = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  expect(r.ok()).toBeTruthy();
  await page.goto(`${base}/kent_admin?section=customers`);
  await page.getByPlaceholder("ابحث بالاسم أو البريد أو الموبايل").fill(email);
  const row = page.getByRole("row").filter({ hasText: email });
  await row
    .getByRole("button", { name: `تعيين كلمة مرور جديدة للعميل ${name}` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`كلمة مرور جديدة لـ ${name}`);
  // The number to check on WhatsApp is shown.
  await expect(dialog).toContainText("01012345678");
  const input = dialog.getByLabel("كلمة المرور الجديدة");
  await expect(input).toBeFocused();

  await input.fill("123");
  await dialog.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(dialog.getByRole("alert")).toContainText("8 أحرف على الأقل");

  await dialog.getByRole("button", { name: "اقترح كلمة مرور" }).click();
  const suggested = await input.inputValue();
  expect(suggested).toMatch(/^Kent-[a-z]{4}\d{4}$/);
  await dialog.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(dialog).toContainText("تم حفظ كلمة المرور الجديدة");
  await expect(dialog).toContainText(suggested);
  await page.screenshot({
    path: test.info().outputPath("customer-password-saved.png"),
  });
  await dialog.getByRole("button", { name: "تم" }).click();
  await expect(dialog).toHaveCount(0);

  for (const [password, status] of [
    ["Kent-Forgotten-2026", 401],
    [suggested, 200],
  ] as const) {
    const login = await page.request.post(`${base}/api/account/login`, {
      headers,
      data: { email, password },
    });
    expect(login.status()).toBe(status);
  }
});
