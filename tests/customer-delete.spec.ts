import { test, expect, type Page } from "@playwright/test";
import { base } from "./support/isolated";

// Manual customer deletion in Admin › Customers: Super Admin only, with an
// explicit confirmation; the customer's orders stay. Isolated runtime only.
const headers = { Origin: base };

async function preview(page: Page, role: "ADMIN" | "SUPER_ADMIN") {
  const r = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role },
  });
  expect(r.ok()).toBeTruthy();
}

test("only the Super Admin deletes a customer, after confirming", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const email = `qa-delete-${stamp}@example.com`;
  const shopper = await browser.newContext();
  const registered = await shopper.request.post(
    `${base}/api/account/register`,
    {
      headers,
      data: {
        email,
        password: "Kent-Delete-Test-2026",
        firstName: "حذف",
        lastName: `تجربة ${stamp}`,
      },
    },
  );
  expect(registered.status()).toBe(201);
  await shopper.close();
  const name = `حذف تجربة ${stamp}`;

  // A registered customer with no orders is listed straight away.
  await preview(page, "ADMIN");
  await page.goto(`${base}/kent_admin?section=customers`);
  await page.getByPlaceholder("ابحث بالاسم أو البريد أو الموبايل").fill(email);
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toBeVisible();
  // Admin: no delete button, and the API refuses.
  await expect(row.getByRole("button", { name: /حذف العميل/ })).toHaveCount(0);
  const id = (
    (await (
      await page.request.get(
        `${base}/api/admin/customers?q=${encodeURIComponent(email)}`,
      )
    ).json()) as { customers: { id: string }[] }
  ).customers[0].id;
  expect(
    (
      await page.request.post(`${base}/api/admin/customers/${id}`, {
        headers,
        data: { action: "delete", confirm: true },
      })
    ).status(),
  ).toBe(403);

  // Super Admin: the button sits at the end of the row; confirm to delete.
  await preview(page, "SUPER_ADMIN");
  await page.goto(`${base}/kent_admin?section=customers`);
  await page.getByPlaceholder("ابحث بالاسم أو البريد أو الموبايل").fill(email);
  await row.getByRole("button", { name: `حذف العميل ${name}` }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText(`حذف العميل ${name}؟`);
  // The row click (customer window) did not open.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await confirm.getByRole("button", { name: "رجوع" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: `حذف العميل ${name}` }).click();
  await page.screenshot({
    path: test.info().outputPath("delete-customer-confirm.png"),
  });
  await confirm.getByRole("button", { name: "نعم، احذف العميل" }).click();
  await expect(page.getByRole("status")).toContainText(`تم حذف العميل ${name}`);
  await expect(row).toHaveCount(0);
  const after = (await (
    await page.request.get(
      `${base}/api/admin/customers?q=${encodeURIComponent(email)}`,
    )
  ).json()) as { customers: unknown[] };
  expect(after.customers).toHaveLength(0);
});
