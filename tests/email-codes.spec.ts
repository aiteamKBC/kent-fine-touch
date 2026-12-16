import { test, expect, type Page } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { base, dataDir } from "./support/isolated";

// Accounts outside example.com must confirm their email with the emailed
// code. The isolated backend writes emails as files instead of sending them.
const emails = path.join(dataDir, "emails");
const password = "Kent-Code-Test-2026!";

async function latestCode(email: string, after = "") {
  let found = "";
  await expect
    .poll(
      async () => {
        const files = await readdir(emails).catch(() => [] as string[]);
        const messages: string[] = [];
        for (const file of files.sort())
          messages.push(
            ...(await readFile(path.join(emails, file), "utf8")).split(
              "-".repeat(79),
            ),
          );
        const mine = messages.filter((m) =>
          m.toLowerCase().includes(`to: ${email}`),
        );
        // File names order messages only to the second, so two codes sent
        // in the same second can be listed either way: take the newest one
        // that is not the code already used.
        const codes = mine.map(
          (m) =>
            m
              .split(/\r?\n\r?\n/)
              .slice(1)
              .join("\n")
              .match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? "",
        );
        found = codes.filter((c) => c && c !== after).at(-1) ?? "";
        return found;
      },
      { timeout: 15_000 },
    )
    .not.toBe("");
  return found;
}

function unique() {
  return `qa-code-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel("رمز التأكيد").fill(code);
}

test("a new account is signed in only after the emailed code", async ({
  page,
}) => {
  const email = unique();
  await page.goto(`${base}/ar/register`);
  await page.getByLabel("الاسم الأول").fill("سارة");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
  await page.getByLabel("رقم الموبايل").fill("01012345678");
  await page.getByRole("button", { name: "إنشاء حساب", exact: true }).click();

  await expect(page.getByText("أرسلنا رمزًا من 6 أرقام إلى")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /إعادة الإرسال بعد/ }),
  ).toBeDisabled();
  const code = await latestCode(email);

  await enterCode(page, code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "تأكيد البريد" }).click();
  await expect(page.getByText("الرمز غير صحيح.")).toBeVisible();

  // Arabic digits from an Arabic keyboard are accepted.
  await enterCode(
    page,
    code.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]),
  );
  await expect(page.getByLabel("رمز التأكيد")).toHaveValue(code);
  await page.getByRole("button", { name: "تأكيد البريد" }).click();
  await expect(page).toHaveURL(`${base}/ar/account`);

  // Signing in later needs no code.
  await page.context().clearCookies();
  const login = await page.request.post(`${base}/api/account/login`, {
    headers: { Origin: base },
    data: { email, password },
  });
  expect(login.status()).toBe(200);
});

test("signing in to an unconfirmed account asks for the code", async ({
  page,
}) => {
  const email = unique();
  const register = await page.request.post(`${base}/api/account/register`, {
    headers: { Origin: base },
    data: { firstName: "هالة", email, password },
  });
  expect(register.status()).toBe(202);
  expect((await register.json()).customer).toBeUndefined();
  const code = await latestCode(email);

  await page.goto(`${base}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await enterCode(page, code);
  await page.getByRole("button", { name: "تأكيد البريد" }).click();
  await expect(page).toHaveURL(`${base}/ar/account`);
});

test("a forgotten password is replaced with the emailed code", async ({
  page,
}) => {
  const email = unique();
  await page.request.post(`${base}/api/account/register`, {
    headers: { Origin: base },
    data: { firstName: "منى", email, password },
  });
  const first = await latestCode(email);
  const verify = await page.request.post(`${base}/api/account/verify`, {
    headers: { Origin: base },
    data: { email, code: first, password },
  });
  expect(verify.status()).toBe(200);
  await page.context().clearCookies();

  // The old reset address leads to the same page.
  await page.goto(`${base}/ar/reset-password`);
  await expect(page).toHaveURL(`${base}/ar/forgot-password`);
  await expect(
    page.getByRole("heading", { name: "نسيت كلمة المرور" }),
  ).toBeVisible();
  await expect(page.getByText("ينتظران ربط")).toHaveCount(0);
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByRole("button", { name: "إرسال الرمز" }).click();
  await expect(page.getByText(email)).toBeVisible();
  const code = await latestCode(email, first);

  const changed = "Kent-Code-Changed-2026!";
  await enterCode(page, code);
  await page.getByLabel("كلمة المرور الجديدة").fill(changed);
  await page.getByRole("button", { name: "حفظ كلمة المرور" }).click();
  await expect(page).toHaveURL(`${base}/ar/account`);

  for (const [pass, status] of [
    [password, 401],
    [changed, 200],
  ] as const) {
    const r = await page.request.post(`${base}/api/account/login`, {
      headers: { Origin: base },
      data: { email, password: pass },
    });
    expect(r.status()).toBe(status);
  }
});

test("the code pages fit a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto(`${base}/ar/forgot-password`);
  await page.getByLabel("البريد الإلكتروني").fill(unique());
  await page.getByRole("button", { name: "إرسال الرمز" }).click();
  await expect(page.getByLabel("رمز التأكيد")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("mobile sign-in and registration keep checkout and toggle passwords without submitting", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const login = `${base}/ar/login?next=checkout`;
  const register = `${base}/ar/register?next=checkout`;
  await page.goto(login);
  const panel = page.locator(".auth-panel");
  const field = panel.getByLabel("كلمة المرور", { exact: true });
  for (const [prompt, link, destination] of [
    ["سجّل الدخول لإتمام الشراء", "إنشاء حساب", register],
    ["أنشئ حسابًا لإتمام الشراء", "تسجيل الدخول", login],
  ]) {
    await expect(panel.getByText(prompt)).toBeVisible();
    await expect(field).toHaveAttribute("type", "password");
    await field.fill(password);
    const reveal = panel.getByRole("button", { name: "إظهار كلمة المرور" });
    await expect(reveal).toHaveAttribute("type", "button");
    await reveal.click();
    await expect(field).toHaveAttribute("type", "text");
    await expect(field).toHaveValue(password);
    await panel.getByRole("button", { name: "إخفاء كلمة المرور" }).click();
    await expect(field).toHaveAttribute("type", "password");
    await expect(field).toHaveValue(password);
    await expect(panel.getByRole("alert")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    await panel.getByRole("link", { name: link, exact: true }).click();
    await expect(page).toHaveURL(destination);
  }
});
