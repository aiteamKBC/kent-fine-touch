import { test, expect } from "@playwright/test";
import type { AdminProduct } from "../frontend/src/lib/model";
import { backendUrl, base } from "./support/isolated";
import { auditEntries, manage } from "./support/backend";

// Real staff accounts on the isolated test backend: store sign-in, audit
// names, Django Administration for Super Admins only, deactivation.
const password = "Kent-Staff-Test-2026";
const stamp = Date.now();
const superAdmin = `qa-super-${stamp}`;
const admin = `qa-admin-${stamp}`;

test.beforeAll(() => {
  process.env.KENT_TEST_STAFF_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    superAdmin,
    "--first-name",
    "أحمد",
    "--role",
    "SUPER_ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
  manage(
    "create_staff",
    "--username",
    admin,
    "--first-name",
    "سارة",
    "--role",
    "ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
});

test("the shared header stays light, mirrors its controls, and supports sign-out", async ({
  page,
}) => {
  const signedIn = await page.request.post(`${base}/api/staff/login`, {
    headers: { Origin: base },
    data: { username: superAdmin, password },
  });
  expect(signedIn.status()).toBe(200);
  await page.setViewportSize({ width: 1768, height: 950 });
  await page.goto(`${base}/kent_admin?section=design`);
  const header = page.getByRole("banner");
  const sidebar = page.locator("#admin-navigation");
  const contact = page.getByRole("region", { name: "بيانات خدمة العملاء" });
  await expect(
    contact.getByRole("textbox", { name: "إيميل خدمة العملاء" }),
  ).toBeVisible();
  await expect(header).toHaveCount(1);
  await expect(page.locator(".admin-preview-bar")).toHaveCount(0);
  await expect(header.locator(".staff-identity")).toContainText("أحمد");
  await expect(header.locator(".staff-identity")).toContainText("مدير عام");
  await expect(
    header.getByText("Kent Fine Touch", { exact: true }),
  ).toHaveCount(1);
  await expect(header.locator("img")).toHaveCount(0);

  const arabicTitle = header.getByText("لوحة إدارة المتجر", { exact: true });
  const englishTitle = header.getByText("Store administration", {
    exact: true,
  });
  const toEnglish = header.getByRole("button", {
    name: "English",
    exact: true,
  });
  const toArabic = header.getByRole("button", { name: "العربية", exact: true });
  const desktop = (await header.boundingBox())!;
  const arabicSidebar = (await sidebar.boundingBox())!;
  expect(desktop.height).toBeGreaterThanOrEqual(72);
  expect(desktop.height).toBeLessThanOrEqual(80);
  expect(desktop.y).toBe(0);
  expect(desktop.x + desktop.width).toBeCloseTo(arabicSidebar.x, 0);
  expect((await arabicTitle.boundingBox())!.x).toBeGreaterThan(
    (await toEnglish.boundingBox())!.x,
  );
  await page.screenshot({
    path: test.info().outputPath("admin-header-desktop-ar.png"),
  });

  await toEnglish.click();
  await expect(englishTitle).toBeVisible();
  await expect(header.locator(".staff-identity")).toContainText("Super Admin");
  const englishHeader = (await header.boundingBox())!;
  const englishSidebar = (await sidebar.boundingBox())!;
  expect(englishHeader.x).toBeCloseTo(
    englishSidebar.x + englishSidebar.width,
    0,
  );
  expect((await englishTitle.boundingBox())!.x).toBeLessThan(
    (await toArabic.boundingBox())!.x,
  );
  await page.screenshot({
    path: test.info().outputPath("admin-header-desktop-en.png"),
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: test.info().outputPath("admin-header-mobile-en.png"),
  });
  await expect(
    header.getByRole("button", { name: /^Account menu/ }),
  ).toBeVisible();
  await toArabic.click();
  await expect(arabicTitle).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("admin-header-mobile-ar.png"),
  });
  await page.setViewportSize({ width: 320, height: 800 });
  const mobile = (await header.boundingBox())!;
  const language = (await toEnglish.boundingBox())!;
  // The account menu (password and log out) is the bar's last control.
  const logout = header.getByRole("button", { name: /^قائمة الحساب/ });
  const logoutBox = (await logout.boundingBox())!;
  expect(language.x + language.width).toBeLessThanOrEqual(
    mobile.x + mobile.width,
  );
  expect(logoutBox.x).toBeGreaterThanOrEqual(mobile.x);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  const menu = header.getByRole("button", { name: "القائمة", exact: true });
  await menu.click();
  await expect(sidebar).toBeVisible();
  expect((await sidebar.boundingBox())!.y).toBeCloseTo(
    mobile.y + mobile.height,
    0,
  );
  await sidebar
    .getByRole("button", { name: "إغلاق القائمة", exact: true })
    .click();
  await expect(sidebar).toBeHidden();

  await logout.click();
  const signOut = page.getByRole("menuitem", { name: "تسجيل الخروج" });
  // The menu fits on the smallest phone.
  const signOutBox = (await signOut.boundingBox())!;
  expect(signOutBox.x).toBeGreaterThanOrEqual(0);
  expect(signOutBox.x + signOutBox.width).toBeLessThanOrEqual(320);
  await page.screenshot({
    path: test.info().outputPath("admin-account-menu-320.png"),
  });
  await signOut.click();
  await expect(
    page.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("main")
      .getByRole("button", { name: "English", exact: true }),
  ).toBeVisible();
  expect((await page.request.get(`${base}/api/admin/products`)).status()).toBe(
    401,
  );
});

test("dashboard mirrors its sidebar, wraps metrics and keeps collection navigation", async ({
  page,
}) => {
  const signedIn = await page.request.post(`${base}/api/staff/login`, {
    headers: { Origin: base },
    data: { username: superAdmin, password },
  });
  expect(signedIn.status()).toBe(200);
  await page.setViewportSize({ width: 1672, height: 941 });
  await page.goto(`${base}/kent_admin`);
  const sidebar = page.locator("#admin-navigation");
  const metrics = page.getByTestId("admin-home-metrics");
  const columns = () =>
    metrics.evaluate(
      (element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length,
    );
  await expect(page.getByRole("heading", { level: 1 })).toContainText("أحمد");
  await expect.poll(columns).toBe(4);
  expect((await sidebar.boundingBox())!.x).toBeGreaterThan(1300);
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Good / })).toContainText(
    "أحمد",
  );
  expect((await sidebar.boundingBox())!.x).toBeLessThan(2);
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await page.getByRole("button", { name: "إظهار أقسام المنتجات" }).click();
  await sidebar.getByRole("button", { name: "المجموعات" }).click();
  await expect(
    page.getByRole("heading", { name: "المجموعات", exact: true }),
  ).toBeVisible();
  await sidebar.getByRole("button", { name: "الرئيسية", exact: true }).click();
  for (const [width, expected] of [
    [900, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 950 });
    await expect.poll(columns).toBe(expected);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await expect(sidebar).toBeHidden();
  const menu = page.getByRole("button", { name: "القائمة", exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(
    sidebar.getByRole("button", { name: "الرئيسية", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebar).toBeHidden();
  await metrics.getByRole("button", { name: /طلبات بانتظار المراجعة/ }).click();
  await expect(
    page.getByRole("heading", { name: "الطلبات", exact: true }),
  ).toBeVisible();
});

test("staff sign in with real accounts, audit names them, Django Administration is for Super Admins", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/kent_admin`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "عرض المتجر" })).toHaveAttribute(
    "href",
    "/ar",
  );
  await expect(main.getByText("معاينة التطوير", { exact: true })).toHaveCount(
    0,
  );
  await expect(main.getByRole("combobox")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("staff-login-ar.png") });
  await page.setViewportSize({ width: 390, height: 720 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: test.info().outputPath("staff-login-mobile-ar.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "English" }).click();
  await expect(
    main.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await expect(
    main.getByText("Development preview", { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(main.getByRole("link", { name: "View store" })).toHaveAttribute(
    "href",
    "/en",
  );
  await page.screenshot({
    path: test.info().outputPath("staff-login-mobile-en.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "العربية" }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const form = page.locator(".staff-login");
  const usernameField = form.getByLabel("اسم المستخدم أو البريد الإلكتروني");
  const passwordField = form.getByLabel("كلمة المرور", { exact: true });
  const submit = form.getByRole("button", {
    name: "تسجيل الدخول",
    exact: true,
  });
  await submit.click();
  await expect(usernameField).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(passwordField).toBeFocused();
  await usernameField.fill(admin);
  await passwordField.fill("wrong-password");
  await form.getByRole("button", { name: "إظهار كلمة المرور" }).click();
  await expect(passwordField).toHaveAttribute("type", "text");
  await form.getByRole("button", { name: "إخفاء كلمة المرور" }).click();
  await expect(passwordField).toHaveAttribute("type", "password");

  let releaseLogin!: () => void;
  const holdLogin = new Promise<void>((resolve) => (releaseLogin = resolve));
  let attempts = 0;
  await page.route("**/api/staff/login", async (route) => {
    attempts++;
    await holdLogin;
    await route.continue();
  });
  try {
    await submit.click();
    await expect(
      form.getByRole("button", { name: "جارٍ تسجيل الدخول…" }),
    ).toBeDisabled();
    await form.evaluate((element: HTMLFormElement) => element.requestSubmit());
  } finally {
    releaseLogin();
  }
  await expect(main.getByRole("alert")).toHaveText(
    "اسم المستخدم أو كلمة المرور غير صحيحة.",
  );
  expect(attempts).toBe(1);
  await page.unroute("**/api/staff/login");
  await passwordField.fill(password);
  await submit.click();

  // Signed in as Sara (Admin): her name, no role switcher.
  await expect(page.locator(".staff-identity")).toContainText("سارة");
  await expect(page.locator(".staff-identity")).toContainText("مدير");
  await expect(page.locator(".role-picker select")).toHaveCount(0);
  // Staff land on Home, greeted by name.
  await expect(
    page.getByRole("heading", { name: /(صباح|مساء) الخير سارة/ }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("staff-admin-ar.png") });

  // Her edit is recorded under her name.
  const products: AdminProduct[] = (
    await (await page.request.get(`${base}/api/admin/products`)).json()
  ).products;
  const product = products.find((p) => p.status === "Active")!;
  const saved = await page.request.post(`${base}/api/admin/products`, {
    headers: { Origin: base },
    data: {
      ...product,
      variants: [
        { ...product.variants[0], price: product.variants[0].price + 7 },
        ...product.variants.slice(1),
      ],
    },
  });
  expect(saved.status()).toBe(200);
  const entry = (await auditEntries("product", product.id)).at(-1)!;
  expect(entry).toMatchObject({ actor: `staff:${admin}`, role: "ADMIN" });

  // Admins cannot use Django Administration.
  const django = await browser.newContext();
  const djangoPage = await django.newPage();
  await djangoPage.goto(`${backendUrl}/kent-admin/`);
  await djangoPage.locator("#id_username").fill(admin);
  await djangoPage.locator("#id_password").fill(password);
  await djangoPage.locator("input[type=submit]").click();
  await expect(djangoPage.locator(".errornote")).toBeVisible();

  // The Super Admin can, sees staff accounts, and data is view only.
  await djangoPage.locator("#id_username").fill(superAdmin);
  await djangoPage.locator("#id_password").fill(password);
  await djangoPage.locator("input[type=submit]").click();
  await expect(djangoPage.locator("#site-name")).toContainText(
    "Kent Fine Touch",
  );
  await djangoPage.screenshot({
    path: test.info().outputPath("django-admin-index.png"),
    fullPage: true,
  });
  await djangoPage.goto(
    `${backendUrl}/kent-admin/catalog/product/${encodeURIComponent(product.id)}/change/`,
  );
  await expect(djangoPage.locator('input[name="_save"]')).toHaveCount(0);
  await djangoPage.goto(`${backendUrl}/kent-admin/auth/user/`);
  await djangoPage.getByRole("link", { name: admin }).click();
  await djangoPage.screenshot({
    path: test.info().outputPath("django-admin-staff.png"),
    fullPage: true,
  });

  // Deactivating Sara ends her access to the store administration at once.
  await djangoPage.locator("#id_is_active").uncheck();
  await djangoPage.locator('input[name="_save"]').click();
  await expect(djangoPage.locator(".messagelist")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  expect((await page.request.get(`${base}/api/admin/products`)).status()).toBe(
    401,
  );
  // Adding a staff member here is one step: email, password, role, sections.
  await djangoPage.goto(`${backendUrl}/kent-admin/auth/user/add/`);
  await expect(djangoPage.locator("input[name=sections]")).toHaveCount(7);
  await djangoPage.screenshot({
    path: test.info().outputPath("django-admin-add-staff.png"),
    fullPage: true,
  });
  await django.close();

  // Super Admin in the store administration; sign out.
  await page
    .locator(".staff-login")
    .getByLabel("اسم المستخدم أو البريد الإلكتروني")
    .fill(superAdmin);
  await page
    .locator(".staff-login")
    .getByLabel("كلمة المرور", { exact: true })
    .fill(password);
  await page
    .locator(".staff-login")
    .getByRole("button", { name: "تسجيل الدخول", exact: true })
    .click();
  await expect(page.locator(".staff-identity")).toContainText("مدير عام");
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(
    page.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  expect((await page.request.get(`${base}/api/admin/products`)).status()).toBe(
    401,
  );
});

test("a forged staff cookie is refused", async ({ playwright }) => {
  const forged = await playwright.request.newContext({
    extraHTTPHeaders: {
      Cookie: `kent-staff=1.${Date.now() + 60000}.${"0".repeat(64)}`,
    },
  });
  expect((await forged.get(`${base}/api/admin/products`)).status()).toBe(401);
  await forged.dispose();
});
