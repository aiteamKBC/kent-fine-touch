import { test, expect, type BrowserContext } from "@playwright/test";
import { base } from "./support/isolated";
import { manage } from "./support/backend";

// Sign in with Google on the isolated test store. The test backend has no
// Google client, so the button stays hidden; the password step after Google
// is driven with a pending identity signed by the test backend itself (the
// exchange with Google is covered by the backend tests).
const stamp = Date.now();
const password = "Kent-Google-Test-2026";

function pendingFor(email: string, customerId: string | null = null) {
  const person = JSON.stringify({
    sub: `g-${email}`,
    email,
    firstName: "منى",
    lastName: "حسن",
  });
  return manage(
    "shell",
    "-c",
    `import json; from commerce import google; print(google.pending_token(json.loads(${JSON.stringify(person)}), ${customerId ? JSON.stringify(customerId) : "None"}))`,
  )
    .trim()
    .split(/\s+/)
    .at(-1)!;
}
async function withPending(context: BrowserContext, token: string) {
  await context.addCookies([
    {
      name: "kent-google-pending",
      value: token,
      url: `${base}/api/account/google`,
    },
  ]);
}

test("the Google button is hidden until Google is configured; problems are explained", async ({
  page,
}) => {
  await page.goto(`${base}/ar/login`);
  await expect(
    page.getByRole("button", { name: "تسجيل الدخول" }),
  ).toBeVisible();
  await expect(page.getByText("المتابعة بحساب Google")).toHaveCount(0);
  expect(
    (await (await page.request.get(`${base}/api/account/google`)).json())
      .configured,
  ).toBe(false);
  await page.goto(`${base}/ar/login?google=cancelled`);
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "تم إلغاء الدخول بحساب Google.",
  );
  // Without a Google client, the start link explains instead of failing.
  await page.goto(`${base}/api/account/google/start?next=checkout`);
  await expect(page).toHaveURL(/\/ar\/login\?google=not_configured/);
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "الدخول بحساب Google غير متاح حاليًا.",
  );
});

test("a new customer from Google chooses a password before the account exists", async ({
  page,
  context,
}) => {
  const email = `qa-google-${stamp}@gmail.com`;
  await withPending(context, pendingFor(email));
  await page.goto(`${base}/ar/register?google=complete`);
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByLabel("الاسم الأول")).toHaveValue("منى");
  await page.getByLabel("كلمة المرور").fill("12345678");
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "راجع الحقول المحددة.",
  );
  await expect(page.getByLabel("كلمة المرور")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.screenshot({
    path: test.info().outputPath("google-password.png"),
  });
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await expect(page).toHaveURL(/\/ar\/account$/);
  const me = await (await page.request.get(`${base}/api/account/me`)).json();
  expect(me.customer).toMatchObject({ email, emailVerified: true });

  // The same pending step cannot be used twice.
  await page.goto(`${base}/ar/register?google=complete`);
  await expect(page).toHaveURL(/\/ar\/account$/);

  // The password works for a normal sign-in.
  const fresh = await page.context().browser()!.newContext();
  const login = await fresh.request.post(`${base}/api/account/login`, {
    headers: { Origin: base },
    data: { email, password },
  });
  expect(login.status()).toBe(200);
  await fresh.close();
});

test("an account with the same email is joined after a new password, keeping it", async ({
  browser,
}) => {
  const email = `qa-google-old-${stamp}@gmail.com`;
  const first = await browser.newContext();
  const registered = await first.request.post(`${base}/api/account/register`, {
    headers: { Origin: base },
    data: { firstName: "قديم", email, password: "Old-Kent-Pass-2026" },
  });
  // Not confirmed yet: the account waits for its emailed code.
  expect(registered.status()).toBe(202);
  const id = manage(
    "shell",
    "-c",
    `from commerce.models import Customer; print(Customer.objects.get(email=${JSON.stringify(email)}).pk)`,
  )
    .trim()
    .split(/\s+/)
    .at(-1)!;
  await first.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await withPending(context, pendingFor(email, id));
  await page.goto(`${base}/ar/register?google=complete`);
  await expect(page.getByText("لديك حساب بهذا البريد")).toBeVisible();
  await expect(page.getByLabel("الاسم الأول")).toHaveCount(0);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "ربط الحساب والدخول" }).click();
  await expect(page).toHaveURL(/\/ar\/account$/);
  const me = await (await page.request.get(`${base}/api/account/me`)).json();
  expect(me.customer).toMatchObject({ id, firstName: "قديم" });
  const old = await page.request.post(`${base}/api/account/login`, {
    headers: { Origin: base },
    data: { email, password: "Old-Kent-Pass-2026" },
  });
  expect(old.status()).toBe(401);
  await context.close();
});
