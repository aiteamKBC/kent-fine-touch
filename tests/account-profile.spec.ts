import { test, expect, type Page } from "@playwright/test";
import { base } from "./support/isolated";

// All accounts and password changes belong to the isolated test backend.
const headers = { Origin: base };
const password = "Kent-Profile-Test-2026!";
const nextPassword = "Kent-Profile-Changed-2026!";

async function registerCustomer(page: Page) {
  const email = `qa-profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await page.request.post(`${base}/api/account/register`, {
    headers,
    data: {
      firstName: "عميل",
      lastName: "اختبار",
      email,
      password,
    },
  });
  expect(response.status()).toBe(201);
  await page.goto(`${base}/ar/account/profile`);
  await expect(
    page.getByRole("heading", { name: "الملف الشخصي", exact: true }),
  ).toBeVisible();
  return email;
}

function accountNavigation(page: Page) {
  return page.getByRole("navigation", { name: "حسابي", exact: true });
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
}

test("profile saves contact details and keeps the account email read-only", async ({
  page,
}) => {
  const email = await registerCustomer(page);
  const details = page.getByRole("form", { name: "بياناتك الشخصية" });
  const emailField = details.getByLabel("البريد الإلكتروني", { exact: true });
  await expect(emailField).toHaveValue(email);
  await expect(emailField).toHaveAttribute("readonly", "");
  await expect(emailField).toHaveAttribute("dir", "ltr");

  await details.getByLabel("الاسم الأول", { exact: true }).fill("أحمد");
  await details.getByLabel("اسم العائلة", { exact: true }).fill("محمد");
  await details.getByLabel("رقم الموبايل (للتوصيل)").fill("01012345678");
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/account/me") &&
        response.request().method() === "PUT",
    ),
    details.getByRole("button", { name: "حفظ التغييرات", exact: true }).click(),
  ]);
  expect(saved.status()).toBe(200);
  expect(saved.request().postDataJSON()).not.toHaveProperty("email");
  await expect(
    page.getByRole("status").filter({ hasText: "تم الحفظ" }),
  ).toBeVisible();
  await expect(
    accountNavigation(page).getByText("أحمد محمد", { exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(details.getByLabel("الاسم الأول", { exact: true })).toHaveValue(
    "أحمد",
  );
  await expect(details.getByLabel("اسم العائلة", { exact: true })).toHaveValue(
    "محمد",
  );
  await expect(details.getByLabel("رقم الموبايل (للتوصيل)")).toHaveValue(
    "01012345678",
  );
  await expect(emailField).toHaveValue(email);

  // The profile redesign must preserve the other account destinations.
  const navigation = accountNavigation(page);
  await expect(
    navigation.getByRole("link", { name: "الملف الشخصي" }),
  ).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "العناوين المحفوظة" }).click();
  await expect(page).toHaveURL(/\/ar\/account\/addresses$/);
  await expect(
    page.getByRole("heading", { name: "العناوين المحفوظة", exact: true }),
  ).toBeVisible();
  await accountNavigation(page)
    .getByRole("link", { name: "طلباتي", exact: true })
    .click();
  await expect(page).toHaveURL(/\/ar\/account\/orders$/);
  await expect(
    page.getByRole("heading", { name: "طلباتي", exact: true }),
  ).toBeVisible();
});

test("security disclosure supports keyboard use, safe cancellation and password changes", async ({
  page,
}) => {
  test.setTimeout(120000);
  const email = await registerCustomer(page);
  const trigger = page.getByRole("button", {
    name: "تغيير كلمة المرور",
    exact: true,
  });
  const current = page.getByLabel("كلمة المرور الحالية", { exact: true });
  const replacement = page.getByLabel("كلمة المرور الجديدة", { exact: true });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(current).toHaveCount(0);
  await expect(replacement).toHaveCount(0);
  const panelId = await trigger.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();

  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(`[id="${panelId}"]`)).toBeVisible();
  await expect(current).toBeFocused();
  await expect(replacement).toHaveAttribute("minlength", "8");
  await expect(current).toHaveAttribute("autocomplete", "current-password");
  await expect(replacement).toHaveAttribute("autocomplete", "new-password");
  // Focusing the field starts a smooth scroll, so read both boxes at the same
  // moment (two separate reads can fall on different scroll positions).
  const [currentBounds, replacementBounds] = await current.evaluate(
    (el, other) =>
      [el, other!].map((node) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, height: r.height };
      }),
    await replacement.elementHandle(),
  );
  expect(replacementBounds!.y).toBeGreaterThanOrEqual(
    currentBounds!.y + currentBounds!.height,
  );
  expect(Math.abs(replacementBounds!.x - currentBounds!.x)).toBeLessThanOrEqual(
    1,
  );

  await current.fill(password);
  await replacement.fill(nextPassword);
  await page.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
  await expect(current).toHaveCount(0);
  await expect(replacement).toHaveCount(0);

  await trigger.click();
  await expect(current).toHaveValue("");
  await expect(replacement).toHaveValue("");
  await current.fill("Incorrect-current-password!");
  await replacement.fill(nextPassword);
  const [invalid] = await Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/api/account/password"),
    ),
    page.getByRole("button", { name: "حفظ كلمة المرور", exact: true }).click(),
  ]);
  expect(invalid.status()).toBe(400);
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(current).toBeVisible();

  await current.fill(password);
  const [changed] = await Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/api/account/password"),
    ),
    page.getByRole("button", { name: "حفظ كلمة المرور", exact: true }).click(),
  ]);
  expect(changed.status()).toBe(200);
  await expect(
    page.getByRole("status").filter({ hasText: "تم تغيير كلمة المرور" }),
  ).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
  await expect(current).toHaveCount(0);

  // Confirm a real password update, not just a successful-looking disclosure.
  const [logout] = await Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/api/account/logout"),
    ),
    accountNavigation(page)
      .getByRole("button", { name: "تسجيل الخروج" })
      .click(),
  ]);
  expect(logout.status()).toBe(200);
  // The isolated Next dev server compiles the sign-in route on its first visit.
  await expect(page).toHaveURL(/\/ar\/login/, { timeout: 30000 });
  const login = await page.request.post(`${base}/api/account/login`, {
    headers,
    data: { email, password: nextPassword },
  });
  expect(login.status()).toBe(200);
  await page.goto(`${base}/ar/account/profile`);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("profile remains usable on desktop, tablet and small phones", async ({
  page,
}, testInfo) => {
  await registerCustomer(page);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  for (const viewport of [
    { name: "desktop", width: 1440, height: 1024 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "mobile", width: 375, height: 667 },
  ]) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await expectNoHorizontalOverflow(page);
    const navigation = accountNavigation(page);
    await expect(
      navigation.getByRole("link", { name: "الملف الشخصي" }),
    ).toBeVisible();
    await expect(
      navigation.getByRole("link", { name: "العناوين المحفوظة" }),
    ).toBeVisible();
    await expect(
      navigation.getByRole("link", { name: "طلباتي", exact: true }),
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`account-profile-${viewport.name}-ar.png`),
      fullPage: false,
    });
    if (viewport.name === "mobile") {
      await page.locator("main").screenshot({
        path: testInfo.outputPath("account-profile-mobile-content-ar.png"),
      });
    }
  }

  const trigger = page.getByRole("button", {
    name: "تغيير كلمة المرور",
    exact: true,
  });
  await trigger.click();
  await expect(
    page.getByLabel("كلمة المرور الحالية", { exact: true }),
  ).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await page
    .getByRole("button", { name: "حفظ كلمة المرور", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "إلغاء", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("account-profile-mobile-security-ar.png"),
    fullPage: false,
  });
});
