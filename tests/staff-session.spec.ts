import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";
import { manage } from "./support/backend";

// The staff session lasts 8 hours from the last use of the dashboard, not
// from sign-in. Runs on the isolated test backend with its own account.
const password = "Kent-Session-Test-2026";
const username = `qa-session-${Date.now()}`;
const headers = { Origin: base };

test.beforeAll(() => {
  process.env.KENT_TEST_STAFF_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    username,
    "--first-name",
    "منى",
    "--role",
    "ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
});

const expiry = async (page: import("@playwright/test").Page) => {
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "kent-staff",
  );
  // When the browser will drop the cookie (Django sets it for 8 hours).
  return cookie ? cookie.expires : null;
};

test("using the dashboard renews the staff session", async ({
  page,
  playwright,
}) => {
  // Signed out, or from another site: nothing is renewed.
  const anonymous = await playwright.request.newContext();
  expect(
    (await anonymous.post(`${base}/api/staff/session`, { headers })).status(),
  ).toBe(401);
  await anonymous.dispose();

  expect(
    (
      await page.request.post(`${base}/api/staff/login`, {
        headers,
        data: { username, password },
      })
    ).status(),
  ).toBe(200);
  const signedIn = await expiry(page);
  expect(signedIn).not.toBeNull();
  expect(
    (
      await page.request.post(`${base}/api/staff/session`, {
        headers: { Origin: "https://example.test" },
      })
    ).status(),
  ).toBe(403);

  // Opening the dashboard renews the cookie with a later expiry.
  await page.waitForTimeout(1100);
  const renewed = page.waitForResponse(
    (r) => r.url().endsWith("/api/staff/session") && r.status() === 200,
  );
  await page.goto(`${base}/kent_admin`);
  await renewed;
  await expect.poll(() => expiry(page)).toBeGreaterThan(signedIn!);
  // Still signed in after a reload.
  await page.reload();
  await expect(
    page.getByRole("button", { name: /^قائمة الحساب/ }),
  ).toBeVisible();
  // The account menu holds "Edit profile", "Change password" and "Log out".
  const account = page.getByRole("button", { name: /^قائمة الحساب/ });
  await account.click();
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("menuitem", { name: "تعديل الملف الشخصي" }),
  ).toBeFocused();
  await expect(
    page.getByRole("menuitem", { name: "تغيير كلمة المرور" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "تسجيل الخروج" }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("account-menu.png") });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(account).toBeFocused();
});
