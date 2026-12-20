import { test, expect, type Page } from "@playwright/test";
import { base } from "./support/isolated";
import { auditEntries, manage } from "./support/backend";

// Super Admin staff management on the isolated runtime: inviting by link,
// accepting it, deactivating, reactivating, a new password, cancelling an
// invitation, and changing one's own password.
const password = "Kent-Staff-Manage-2026";
const stamp = Date.now();
const owner = `qa-owner-${stamp}`;
const headers = { Origin: base };

test.beforeAll(() => {
  process.env.KENT_TEST_STAFF_PASSWORD = password;
  manage(
    "create_staff",
    "--username",
    owner,
    "--first-name",
    "أحمد",
    "--role",
    "SUPER_ADMIN",
    "--password-env",
    "KENT_TEST_STAFF_PASSWORD",
  );
});

async function signIn(page: Page, username: string, secret = password) {
  const response = await page.request.post(`${base}/api/staff/login`, {
    headers,
    data: { username, password: secret },
  });
  return response.status();
}

test("a Super Admin invites a new staff member who joins with their own password", async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const email = `qa-joiner-${stamp}@example.com`;
  expect(await signIn(page, owner)).toBe(200);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(`${base}/kent_admin?section=staff`);
  await expect(
    page.getByRole("heading", { name: "إدارة الموظفين", exact: true }),
  ).toBeVisible();
  const team = page.getByRole("region", { name: /الموظفون/ });
  const me = team.locator("tr", { hasText: owner });
  await expect(me).toContainText("أنت");
  await expect(me).toContainText("حسابك");
  await expect(me.getByRole("button")).toHaveCount(0);

  // Invite: the email is checked first.
  await page.getByRole("button", { name: "دعوة موظف" }).click();
  const invite = page.getByRole("dialog", { name: "دعوة موظف" });
  await invite.getByLabel("البريد الإلكتروني للموظف").fill("not-an-email");
  await invite.getByRole("button", { name: "إنشاء رابط الدعوة" }).click();
  await expect(invite.getByText("اكتب بريدًا إلكترونيًا صحيحًا.")).toBeVisible();
  await expect(invite.getByLabel("البريد الإلكتروني للموظف")).toBeFocused();
  await invite.getByLabel("البريد الإلكتروني للموظف").fill(email);
  await expect(invite.getByRole("radio", { name: /^مدير يرى/ })).toBeChecked();
  // An Admin gets the sections ticked here: every one by default; at least one.
  const picker = invite.getByRole("group", { name: /الأقسام التي يراها/ });
  await expect(picker.getByRole("checkbox", { checked: true })).toHaveCount(7);
  await picker.getByRole("button", { name: "إلغاء الكل" }).click();
  await invite.getByRole("button", { name: "إنشاء رابط الدعوة" }).click();
  await expect(
    invite.getByText("اختر قسمًا واحدًا على الأقل للمدير."),
  ).toBeVisible();
  // Order actions bring Orders with them.
  await picker.getByLabel("تغيير حالة الطلب").check();
  await expect(picker.getByLabel("الطلبات", { exact: true })).toBeChecked();
  await picker.getByLabel("العملاء").check();
  await page.screenshot({
    path: test.info().outputPath("staff-invite-dialog.png"),
  });
  await invite.getByRole("button", { name: "إنشاء رابط الدعوة" }).click();
  const ready = page.getByRole("dialog", { name: "رابط الدعوة جاهز" });
  const linkField = ready.getByRole("textbox", { name: "رابط الدعوة" });
  await expect(linkField).toHaveValue(
    new RegExp(`^${base}/kent_admin/invite/\\d+\\.[0-9a-f]{64}$`),
  );
  const link = await linkField.inputValue();
  await page.screenshot({
    path: test.info().outputPath("staff-invite-link.png"),
  });
  await ready.getByRole("button", { name: "تم" }).click();
  const pending = page.getByRole("region", { name: /دعوات لم تُقبل بعد/ });
  await expect(pending).toContainText(email);
  await expect(pending).toContainText("الطلبات، تغيير حالة الطلب، العملاء");

  // The same email cannot be invited twice.
  await page.getByRole("button", { name: "دعوة موظف" }).click();
  await invite.getByLabel("البريد الإلكتروني للموظف").fill(email);
  await invite.getByRole("button", { name: "إنشاء رابط الدعوة" }).click();
  await expect(invite.getByText(/توجد دعوة معلقة لهذا البريد/)).toBeVisible();
  await invite.getByRole("button", { name: "رجوع" }).click();

  // The new staff member opens the link on their own device.
  const device = await browser.newContext();
  const joiner = await device.newPage();
  await joiner.setViewportSize({ width: 390, height: 844 });
  await joiner.goto(link);
  await expect(
    joiner.getByRole("heading", { name: "انضم إلى لوحة إدارة المتجر" }),
  ).toBeVisible();
  await expect(joiner.getByLabel("البريد الإلكتروني")).toHaveValue(email);
  await expect(joiner.getByText(/بدور «مدير»/)).toBeVisible();
  await joiner.getByLabel("الاسم الأول").fill("منى");
  await joiner
    .getByLabel("كلمة المرور", { exact: true })
    .fill("Kent-Mona-2026");
  await joiner.getByLabel("تأكيد كلمة المرور").fill("Kent-Mona-2027");
  await joiner.getByRole("button", { name: "إنشاء الحساب والدخول" }).click();
  await expect(joiner.getByText("كلمتا المرور غير متطابقتين.")).toBeVisible();
  await joiner.screenshot({
    path: test.info().outputPath("staff-invite-accept-mobile.png"),
    fullPage: true,
  });
  await joiner.getByLabel("تأكيد كلمة المرور").fill("Kent-Mona-2026");
  // An email typed (or filled in by the browser) as a name is refused.
  await joiner.getByLabel(/اسم العائلة/).fill(email);
  await joiner.getByRole("button", { name: "إنشاء الحساب والدخول" }).click();
  await expect(
    joiner.getByText("اكتب اسم العائلة هنا، لا البريد الإلكتروني."),
  ).toBeVisible();
  await joiner.getByLabel(/اسم العائلة/).fill("");
  await joiner.getByRole("button", { name: "إنشاء الحساب والدخول" }).click();
  // Signed in as an Admin, who does not see staff management.
  await expect(joiner).toHaveURL(`${base}/kent_admin`);
  await expect(joiner.locator(".staff-identity")).toContainText("منى");
  await expect(joiner.locator(".staff-identity")).toContainText("مدير");
  await joiner.getByRole("button", { name: "القائمة" }).click();
  await expect(
    joiner.locator(".admin-sidebar nav button", { hasText: "إدارة الموظفين" }),
  ).toHaveCount(0);
  expect((await joiner.request.get(`${base}/api/admin/staff`)).status()).toBe(
    403,
  );
  // Only the granted sections appear, and the API refuses the others.
  const joinerNav = joiner.locator(".admin-sidebar nav");
  await expect(
    joinerNav.getByRole("button", { name: /^الطلبات/ }),
  ).toBeVisible();
  await expect(
    joinerNav.getByRole("button", { name: "العملاء", exact: true }),
  ).toBeVisible();
  for (const hidden of [
    "الرئيسية",
    "المنتجات",
    "سجل المبيعات",
    "التصميم والمحتوى",
  ])
    await expect(
      joinerNav.getByRole("button", { name: hidden, exact: true }),
    ).toHaveCount(0);
  expect(
    (await joiner.request.get(`${base}/api/admin/products`)).status(),
  ).toBe(403);
  expect(
    (
      await joiner.request.get(`${base}/api/admin/history/transactions`)
    ).status(),
  ).toBe(403);
  await joiner.screenshot({
    path: test.info().outputPath("staff-admin-sections-mobile.png"),
  });

  // The link works once.
  const again = await browser.newContext();
  const second = await again.newPage();
  await second.goto(link);
  await expect(
    second.getByRole("heading", { name: "استُخدم هذا الرابط بالفعل" }),
  ).toBeVisible();
  await again.close();

  // The Super Admin's open page updates by itself: invitation gone, member in.
  const row = team.locator("tr", { hasText: email });
  await expect(row).toContainText("منى", { timeout: 20000 });
  await expect(pending).toHaveCount(0);
  await expect(row).toContainText("نشط");

  // Deactivate: she is signed out at once and cannot sign in.
  await row.getByRole("button", { name: `إدارة حساب منى` }).click();
  const manageDialog = page.getByRole("dialog", { name: "إدارة حساب منى" });
  await page.screenshot({
    path: test.info().outputPath("staff-manage-dialog.png"),
  });
  await manageDialog.getByRole("button", { name: "إيقاف الحساب" }).click();
  await manageDialog.getByRole("button", { name: "تأكيد الإيقاف" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "أُوقف حساب منى." }),
  ).toBeVisible();
  await expect(manageDialog.getByText("الحساب موقوف")).toBeVisible();
  await joiner.reload();
  await expect(
    joiner.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  expect(await signIn(joiner, email, "Kent-Mona-2026")).toBe(401);

  // Reactivate and give her a new password.
  await manageDialog.getByRole("button", { name: "إعادة التفعيل" }).click();
  await expect(
    manageDialog.getByRole("button", { name: "تعيين كلمة مرور جديدة" }),
  ).toBeVisible();
  await manageDialog
    .getByRole("button", { name: "تعيين كلمة مرور جديدة" })
    .click();
  await manageDialog.getByLabel("كلمة المرور الجديدة").fill("12345678");
  await manageDialog.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(manageDialog.locator("[aria-invalid=true]")).toHaveCount(1);
  await manageDialog
    .getByLabel("كلمة المرور الجديدة")
    .fill("Kent-Mona-New-2026");
  await manageDialog.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "حُفظت كلمة المرور الجديدة." }),
  ).toBeVisible();
  expect(await signIn(joiner, email, "Kent-Mona-2026")).toBe(401);
  expect(await signIn(joiner, email, "Kent-Mona-New-2026")).toBe(200);

  // Give her Products too; she sees it after a reload.
  await manageDialog.getByLabel("المنتجات والمجموعات").check();
  await manageDialog.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "حُفظت أقسام منى." }),
  ).toBeVisible();
  await expect(row).toContainText("المنتجات والمجموعات");
  await joiner.goto(`${base}/kent_admin`);
  await joiner.getByRole("button", { name: "القائمة" }).click();
  await expect(
    joinerNav.getByRole("button", { name: "المنتجات", exact: true }),
  ).toBeVisible();

  // Promote her; then the Super Admin closes the dialog.
  await manageDialog.getByRole("radio", { name: /^مدير عام/ }).check();
  await expect(
    manageDialog.getByRole("group", { name: /الأقسام التي يراها/ }),
  ).toHaveCount(0);
  await manageDialog.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(row).toContainText("مدير عام");

  // Delete for good: asked to confirm, then gone from the list and signed out.
  await manageDialog.getByRole("button", { name: "حذف الحساب" }).click();
  await expect(manageDialog.getByText(/سيُحذف حساب منى نهائيًا/)).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("staff-delete-confirm.png"),
  });
  await manageDialog.getByRole("button", { name: "تأكيد الحذف" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "حُذف حساب منى." }),
  ).toBeVisible();
  await expect(manageDialog).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect((await joiner.request.get(`${base}/api/staff/me`)).status()).toBe(401);
  expect(await signIn(joiner, email, "Kent-Mona-New-2026")).toBe(401);

  // The home greets the Super Admin by first name only.
  await page.goto(`${base}/kent_admin?section=home`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /^(صباح|مساء) الخير أحمد$/,
  );

  // Edit profile: the Super Admin changes their own name; the greeting follows.
  await page.getByRole("button", { name: /^قائمة الحساب/ }).click();
  await page.getByRole("menuitem", { name: "تعديل الملف الشخصي" }).click();
  const profile = page.getByRole("dialog", { name: "تعديل الملف الشخصي" });
  await expect(profile.getByLabel("الاسم الأول")).toHaveValue("أحمد");
  await profile.getByLabel("الاسم الأول").fill("ahmed@example.com");
  await profile.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(
    profile.getByText("اكتب اسمك هنا، لا البريد الإلكتروني."),
  ).toBeVisible();
  await profile.getByLabel("الاسم الأول").fill("سامي");
  await profile.getByLabel(/اسم العائلة/).fill("النجار");
  await page.screenshot({
    path: test.info().outputPath("staff-edit-profile.png"),
  });
  await profile.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "حُفظ اسمك." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /^(صباح|مساء) الخير سامي$/,
  );
  await expect(page.locator(".staff-identity")).toContainText("سامي النجار");
  // From the profile, "Change password" opens the password dialog.
  await page.getByRole("button", { name: /^قائمة الحساب/ }).click();
  await page.getByRole("menuitem", { name: "تعديل الملف الشخصي" }).click();
  await profile.getByRole("button", { name: "تغيير كلمة المرور" }).click();
  await expect(
    page.getByRole("dialog", { name: "تغيير كلمة المرور" }),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: "تغيير كلمة المرور" })
    .getByRole("button", { name: "إلغاء" })
    .click();

  // Everything is in the audit history, under the right names.
  const actions = (await auditEntries("staff"))
    .filter(
      (e) => JSON.stringify(e).includes(email) || e.actor === `staff:${email}`,
    )
    .map((e) => e.action);
  expect(actions).toEqual(
    expect.arrayContaining(["invite", "invite_accepted", "deleted"]),
  );
  expect((await auditEntries("staff")).map((e) => e.action)).toContain(
    "profile_changed",
  );
  await device.close();
});

test("a cancelled invitation stops working, and staff change their own password", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const email = `qa-cancelled-${stamp}@example.com`;
  expect(await signIn(page, owner)).toBe(200);
  await page.goto(`${base}/kent_admin?section=staff`);
  await page.getByRole("button", { name: "دعوة موظف" }).click();
  const invite = page.getByRole("dialog", { name: "دعوة موظف" });
  await invite.getByLabel("البريد الإلكتروني للموظف").fill(email);
  await invite.getByRole("radio", { name: /^مدير عام/ }).check();
  await invite.getByRole("button", { name: "إنشاء رابط الدعوة" }).click();
  const link = await page
    .getByRole("textbox", { name: "رابط الدعوة" })
    .inputValue();
  await page.getByRole("button", { name: "تم" }).click();
  const pending = page.getByRole("region", { name: /دعوات لم تُقبل بعد/ });
  await expect(pending).toContainText("مدير عام");
  await pending.getByRole("button", { name: `إلغاء دعوة ${email}` }).click();
  await page
    .getByRole("dialog", { name: "إلغاء الدعوة؟" })
    .getByRole("button", { name: "إلغاء الدعوة" })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "أُلغيت الدعوة." }),
  ).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  const other = await browser.newContext();
  const visitor = await other.newPage();
  await visitor.goto(link);
  await expect(
    visitor.getByRole("heading", { name: "أُلغيت هذه الدعوة" }),
  ).toBeVisible();
  await visitor.goto(`${base}/kent_admin/invite/12.${"a".repeat(64)}`);
  await expect(
    visitor.getByRole("heading", { name: "رابط الدعوة غير صالح" }),
  ).toBeVisible();
  await other.close();

  // Own password, from the header: other sessions end, this one stays.
  const elsewhere = await browser.newContext();
  const tablet = await elsewhere.newPage();
  expect(await signIn(tablet, owner)).toBe(200);
  await page.getByRole("button", { name: /^قائمة الحساب/ }).click();
  await page.getByRole("menuitem", { name: "تغيير كلمة المرور" }).click();
  const change = page.getByRole("dialog", { name: "تغيير كلمة المرور" });
  await expect(change).toHaveCSS("width", "440px");
  await page.screenshot({
    path: test.info().outputPath("password-desktop.png"),
  });
  const currentPassword = change.getByLabel("كلمة المرور الحالية");
  await currentPassword.fill("wrong-password");
  await change
    .getByRole("button", { name: "إظهار كلمة المرور" })
    .first()
    .click();
  await expect(currentPassword).toHaveAttribute("type", "text");
  await change.getByRole("button", { name: "إخفاء كلمة المرور" }).click();
  await expect(currentPassword).toHaveAttribute("type", "password");
  await change
    .getByLabel("كلمة المرور الجديدة", { exact: true })
    .fill("Kent-Owner-New-2026");
  await change
    .getByLabel("تأكيد كلمة المرور الجديدة")
    .fill("Kent-Owner-New-2026");
  await change.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(
    change.getByText("كلمة المرور الحالية غير صحيحة."),
  ).toBeVisible();
  await currentPassword.fill(password);
  await change.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "تم تغيير كلمة المرور." }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "إدارة الموظفين", exact: true }),
  ).toBeVisible();
  await tablet.goto(`${base}/kent_admin`);
  await expect(
    tablet.getByRole("heading", { name: "مرحبًا بعودتك" }),
  ).toBeVisible();
  expect(await signIn(tablet, owner, "Kent-Owner-New-2026")).toBe(200);
  await elsewhere.close();

  // Narrow screens: the list stacks and nothing overflows.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: test.info().outputPath("staff-mobile.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: /^قائمة الحساب/ }).click();
  await page.getByRole("menuitem", { name: "تغيير كلمة المرور" }).click();
  await expect(change).toHaveCSS("width", "366px");
  await page.screenshot({
    path: test.info().outputPath("password-mobile.png"),
  });
  await change.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(change).toHaveCount(0);

  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: /^Account menu/ }).click();
  await page.getByRole("menuitem", { name: "Change password" }).click();
  const changeEn = page.getByRole("dialog", { name: "Change password" });
  await expect(changeEn).toHaveCSS("direction", "ltr");
  await expect(changeEn).toHaveCSS("width", "366px");
  await expect(
    changeEn.getByRole("button", { name: "Show password" }),
  ).toHaveCount(3);
  await changeEn.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(changeEn).toHaveCount(0);
});
