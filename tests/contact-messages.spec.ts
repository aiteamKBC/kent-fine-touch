import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

// A visitor writes from Contact us; staff read it in Admin › Messages.
// Isolated runtime only.
const headers = { Origin: base };

test("a Contact us message reaches Admin › Messages", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const name = `زائر ${stamp}`;
  const text = `أريد عرض سعر لعشرة أطقم مكتب ${stamp}`;

  // Staff already have the dashboard open when the message arrives.
  const r = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  expect(r.ok()).toBeTruthy();
  await page.goto(`${base}/kent_admin?section=customers`);
  await expect(page.getByRole("button", { name: "الرسائل" })).toBeVisible();

  const visitor = await browser.newPage();
  await visitor.goto(`${base}/ar/contact`);
  await expect(
    visitor.getByRole("link", { name: "تواصل معنا" }).first(),
  ).toHaveAttribute("aria-current", "page");
  await visitor.getByLabel("الاسم").fill(name);
  await visitor.getByLabel("البريد الإلكتروني").fill(`qa-${stamp}@example.com`);
  await visitor.getByLabel("رقم الموبايل").fill("01012345678");
  await visitor.getByLabel("رسالتك").fill(text);
  await visitor.getByRole("button", { name: "إرسال", exact: true }).click();
  await expect(visitor.getByRole("status")).toContainText(
    "تم إرسال رسالتك بنجاح",
  );
  await visitor.close();

  // The dashboard announces it, like a new order.
  const toast = page.getByRole("status").filter({ hasText: "رسالة جديدة" });
  await expect(toast).toContainText(`من ${name}`, { timeout: 20000 });
  await expect(
    page.getByRole("button", { name: /الرسائل/ }).locator(".nav-badge"),
  ).toBeVisible();
  await toast.getByRole("button", { name: "فتح الرسائل" }).click();
  const card = page.getByRole("listitem").filter({ hasText: text });
  await expect(card).toContainText(name);
  await expect(card).toContainText("جديدة");
  await page.screenshot({
    path: test.info().outputPath("messages-admin.png"),
  });
  await expect(card.getByRole("link", { name: "واتساب" })).toHaveAttribute(
    "href",
    "https://wa.me/201012345678",
  );
  // The number can be copied to reach the customer another way.
  await page
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await card.getByRole("button", { name: `نسخ رقم الموبايل: ${name}` }).click();
  await expect(card.getByRole("button", { name: "تم النسخ" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "01012345678",
  );
  await card.getByRole("button", { name: "تعليم كمقروءة" }).click();
  await expect(
    card.getByRole("button", { name: "تعليم كغير مقروءة" }),
  ).toBeVisible();
  await expect(card).not.toContainText("جديدة");

  page.once("dialog", (dialog) => dialog.accept());
  await card.getByRole("button", { name: `حذف: ${name}` }).click();
  await expect(page.getByText(text)).toHaveCount(0);
});
