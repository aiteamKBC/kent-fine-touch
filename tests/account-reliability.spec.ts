import { test, expect, type Page, type Route } from "@playwright/test";
import type { PublicProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";

// Browser requests use only the isolated frontend and disposable backend data.
const headers = { Origin: base };
const password = "Kent-Reliability-2026!";
const genericError = "تعذر إتمام العملية. حاول مرة أخرى.";
const passwordHint = "8 أحرف على الأقل، وليست أرقامًا فقط أو كلمة شائعة.";
const meUrl = `${base}/api/account/me`;
const passwordUrl = `${base}/api/account/password`;
type Customer = { firstName: string; lastName: string; phone: string };
type Order = {
  number: number;
  version: string;
  status: string;
  shippingAddress: { line1: string };
  items: { quantity: number }[];
};

async function registerCustomer(page: Page) {
  const response = await page.request.post(`${base}/api/account/register`, {
    headers,
    data: {
      firstName: "عميل",
      lastName: "اختبار",
      email: `qa-reliability-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      password,
    },
  });
  expect(response.status()).toBe(201);
  await page.goto(`${base}/ar/account/profile`);
  await expect(
    page.getByRole("heading", { name: "الملف الشخصي", exact: true }),
  ).toBeVisible();
}

async function customer(page: Page) {
  const response = await page.request.get(meUrl);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { customer: Customer }).customer;
}

const navigation = (page: Page) =>
  page.getByRole("navigation", { name: "حسابي", exact: true });
const mainAlert = (page: Page) => page.locator("main").getByRole("alert");

async function rejectRequest(
  page: Page,
  url: string,
  status: number | "offline",
  code: string,
  action: () => Promise<void>,
) {
  const handler = async (route: Route) => {
    if (status === "offline") await route.abort("failed");
    else await route.fulfill({ status, json: { code } });
  };
  await page.route(url, handler);
  try {
    const finished =
      status === "offline"
        ? page.waitForEvent("requestfailed", {
            predicate: (request) => request.url() === url,
          })
        : page.waitForResponse((response) => response.url() === url);
    await action();
    await finished;
  } finally {
    await page.unroute(url, handler);
  }
}

test("profile serializes pending saves and shows the latest persisted contact data", async ({
  page,
}) => {
  await registerCustomer(page);
  const form = page.getByRole("form", { name: "بياناتك الشخصية" });
  const firstName = form.getByLabel("الاسم الأول", { exact: true });
  const lastName = form.getByLabel("اسم العائلة", { exact: true });
  const phone = form.getByLabel("رقم الموبايل (للتوصيل)");
  const save = form.getByRole("button", { name: "حفظ التغييرات", exact: true });
  const passwordControl = page.getByRole("button", {
    name: "تغيير كلمة المرور",
    exact: true,
  });
  await firstName.fill("أحمد");
  await lastName.fill("محمد");
  await phone.fill("01012345678");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  const handler = async (route: Route) => {
    if (route.request().method() === "PUT") {
      writes += 1;
      await gate;
    }
    await route.continue();
  };
  await page.route(meUrl, handler);
  try {
    await save.click();
    await expect.poll(() => writes).toBe(1);
    await expect(form).toHaveAttribute("aria-busy", "true");
    for (const control of [firstName, lastName, phone, save])
      await expect(control).toBeDisabled();
    // A second submit event cannot bypass the guard before the first response.
    await form.evaluate((element: HTMLFormElement) => element.requestSubmit());
    expect(writes).toBe(1);
    // Moving to another available control is deliberate and must survive save.
    await passwordControl.focus();
    await expect(passwordControl).toBeFocused();
    const saved = page.waitForResponse(
      (response) =>
        response.url() === meUrl && response.request().method() === "PUT",
    );
    release();
    expect((await saved).status()).toBe(200);
    await expect(form).toHaveAttribute("aria-busy", "false");
    await expect(save).toBeEnabled();
    expect(writes).toBe(1);
  } finally {
    release();
    await page.unroute(meUrl, handler);
  }
  await expect(
    navigation(page).getByText("أحمد محمد", { exact: true }),
  ).toBeVisible();
  expect(await customer(page)).toMatchObject({
    firstName: "أحمد",
    lastName: "محمد",
    phone: "01012345678",
  });
  await expect(passwordControl).toBeFocused();

  await firstName.fill("سارة");
  await phone.fill("01234567890");
  const [latest] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === meUrl && response.request().method() === "PUT",
    ),
    phone.press("Enter"),
  ]);
  expect(latest.status()).toBe(200);
  await expect(
    navigation(page).getByText("سارة محمد", { exact: true }),
  ).toBeVisible();
  await expect(firstName).toHaveValue("سارة");
  expect(await customer(page)).toMatchObject({
    firstName: "سارة",
    lastName: "محمد",
    phone: "01234567890",
  });
  // The refreshed PhoneInput remounts; focus returns to the stable save button.
  await expect(save).toBeFocused();
  await page.reload();
  await expect(firstName).toHaveValue("سارة");
  await expect(phone).toHaveValue("01234567890");
});

test("failed profile saves preserve entered data and restore the initiating control", async ({
  page,
}) => {
  await registerCustomer(page);
  const original = await customer(page);
  const form = page.getByRole("form", { name: "بياناتك الشخصية" });
  const name = form.getByLabel("الاسم الأول", { exact: true });
  const phone = form.getByLabel("رقم الموبايل (للتوصيل)");
  const save = form.getByRole("button", { name: "حفظ التغييرات", exact: true });
  await name.fill("تعديل لم يُحفظ");
  await phone.fill("01012345678");
  for (const failure of [500, "offline"] as const) {
    for (const trigger of ["input", "button"] as const) {
      const control = trigger === "input" ? phone : save;
      await control.focus();
      await rejectRequest(page, meUrl, failure, "", () =>
        trigger === "input" ? phone.press("Enter") : save.click(),
      );
      await expect(mainAlert(page)).toHaveText(genericError);
      await expect(form).toHaveAttribute("aria-busy", "false");
      await expect(control).toBeEnabled();
      await expect(control).toBeFocused();
      await expect(name).toHaveValue("تعديل لم يُحفظ");
      await expect(phone).toHaveValue("01012345678");
      expect(await customer(page)).toEqual(original);
    }
  }
});

test("failed logout preserves the session and successful retry clears it", async ({
  page,
}) => {
  test.setTimeout(90000);
  await registerCustomer(page);
  const logoutUrl = `${base}/api/account/logout`;
  const logout = navigation(page).getByRole("button", {
    name: "تسجيل الخروج",
    exact: true,
  });
  for (const failure of [500, "offline"] as const) {
    await rejectRequest(page, logoutUrl, failure, "", () => logout.click());
    await expect(mainAlert(page)).toHaveText(genericError);
    await expect(page).toHaveURL(/\/ar\/account\/profile$/);
    await expect(logout).toBeEnabled();
    await expect(logout).toBeFocused();
    await expect(
      navigation(page).getByText("عميل اختبار", { exact: true }),
    ).toBeVisible();
    expect(await customer(page)).toMatchObject({
      firstName: "عميل",
      lastName: "اختبار",
    });
  }
  const [response] = await Promise.all([
    page.waitForResponse((result) => result.url() === logoutUrl),
    logout.click(),
  ]);
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/ar\/login/, { timeout: 30000 });
  expect((await page.request.get(meUrl)).status()).toBe(401);
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "kent-customer",
    ),
  ).toBe(false);
});

test("password failures distinguish connectivity, session, current password and validation without losing input", async ({
  page,
}) => {
  test.setTimeout(90000);
  await registerCustomer(page);
  await page
    .getByRole("button", { name: "تغيير كلمة المرور", exact: true })
    .click();
  const form = page.getByRole("form", {
    name: "تغيير كلمة المرور",
    exact: true,
  });
  const current = form.getByLabel("كلمة المرور الحالية", { exact: true });
  const next = form.getByLabel("كلمة المرور الجديدة", { exact: true });
  const save = form.getByRole("button", {
    name: "حفظ كلمة المرور",
    exact: true,
  });
  const replacement = "Kent-Changed-Reliability-2026!";
  await current.fill(password);
  await next.fill(replacement);
  for (const status of ["offline", 500, 503, 403, 401] as const) {
    await rejectRequest(
      page,
      passwordUrl,
      status,
      status === 401 ? "signed_out" : "",
      () => save.click(),
    );
    await expect(mainAlert(page)).toHaveText(
      status === 401 ? "انتهت الجلسة. سجّل الدخول مرة أخرى." : genericError,
    );
    await expect(current).toHaveValue(password);
    await expect(next).toHaveValue(replacement);
    await expect(save).toBeEnabled();
    await expect(form).toBeVisible();
  }
  // These two errors come from the actual isolated backend validators.
  for (const scenario of [
    {
      current: "Wrong-current-password!",
      next: replacement,
      code: "credentials",
      message: "كلمة المرور الحالية غير صحيحة.",
    },
    {
      current: password,
      next: "12345678",
      code: "invalid",
      message: passwordHint,
    },
  ]) {
    await current.fill(scenario.current);
    await next.fill(scenario.next);
    const [response] = await Promise.all([
      page.waitForResponse((result) => result.url() === passwordUrl),
      save.click(),
    ]);
    expect(response.status()).toBe(400);
    expect((await response.json()).code).toBe(scenario.code);
    await expect(mainAlert(page)).toHaveText(scenario.message);
    await expect(current).toHaveValue(scenario.current);
    await expect(next).toHaveValue(scenario.next);
    await expect(form).toBeVisible();
  }
});

async function createOrder(page: Page) {
  const catalogResponse = await page.request.get(`${base}/api/catalog`);
  expect(catalogResponse.status()).toBe(200);
  const products = (
    (await catalogResponse.json()) as { products: PublicProduct[] }
  ).products;
  const variant = products
    .flatMap((product) => product.variants)
    .find((item) => !item.incomplete && item.price > 0 && item.inventory >= 2);
  expect(
    variant,
    "An available canonical fixture variant is required",
  ).toBeDefined();
  const response = await page.request.post(`${base}/api/checkout`, {
    headers,
    data: {
      items: [{ variantId: variant!.id, quantity: 1 }],
      paymentMethod: "cod",
      address: {
        name: "عميل اختبار",
        phone: "01012345678",
        line1: "١٢ شارع النيل",
        city: "المعادي",
        governorate: "القاهرة",
      },
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { order: Order }).order;
}

test("order forms preserve keyboard focus through editing, backing out and cancellation", async ({
  page,
}) => {
  test.setTimeout(120000);
  await registerCustomer(page);
  const order = await createOrder(page);
  const endpoint = `${base}/api/account/orders/${order.number}`;
  const readOrder = async () => {
    const response = await page.request.get(endpoint);
    expect(response.status()).toBe(200);
    return ((await response.json()) as { order: Order }).order;
  };
  try {
    await page.goto(`${base}/ar/account/orders`);
    const card = page
      .locator("main details")
      .filter({ hasText: `طلب #${order.number}` });
    const summary = card.locator("summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    const deliveryAction = card.getByRole("button", {
      name: "تعديل العنوان",
      exact: true,
    });
    const itemsAction = card.getByRole("button", {
      name: "تعديل المنتجات",
      exact: true,
    });
    const cancelAction = card.getByRole("button", {
      name: "إلغاء الطلب",
      exact: true,
    });
    const deliveryForm = card.getByRole("form", {
      name: "تعديل عنوان التوصيل والموبايل",
    });
    const itemsForm = card.getByRole("form", { name: "تعديل المنتجات" });
    const cancelForm = card.getByRole("form", { name: "تأكيد إلغاء الطلب؟" });
    for (const { action, form, firstControl } of [
      {
        action: deliveryAction,
        form: deliveryForm,
        firstControl: deliveryForm.getByLabel("اسم المستلم", { exact: true }),
      },
      {
        action: itemsAction,
        form: itemsForm,
        firstControl: itemsForm.getByRole("spinbutton").first(),
      },
      {
        action: cancelAction,
        form: cancelForm,
        firstControl: cancelForm.getByRole("button", {
          name: "رجوع",
          exact: true,
        }),
      },
    ]) {
      await action.focus();
      await page.keyboard.press("Enter");
      await expect(firstControl).toBeFocused();
      await form.getByRole("button", { name: "رجوع", exact: true }).click();
      await expect(action).toBeFocused();
    }
    expect((await readOrder()).status).toBe("pending");
    await deliveryAction.click();
    await deliveryForm
      .getByLabel("العنوان (الشارع ورقم المبنى)")
      .fill("عنوان التوصيل المعدل");
    const [deliverySaved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url() === endpoint && response.request().method() === "POST",
      ),
      deliveryForm
        .getByRole("button", { name: "حفظ التغييرات", exact: true })
        .click(),
    ]);
    expect(deliverySaved.status()).toBe(200);
    await expect(deliveryAction).toBeFocused();
    expect((await readOrder()).shippingAddress.line1).toBe(
      "عنوان التوصيل المعدل",
    );
    await itemsAction.click();
    await itemsForm.getByRole("spinbutton").first().fill("2");
    const [itemsSaved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url() === endpoint && response.request().method() === "POST",
      ),
      itemsForm
        .getByRole("button", { name: "حفظ التغييرات", exact: true })
        .click(),
    ]);
    expect(itemsSaved.status()).toBe(200);
    await expect(itemsAction).toBeFocused();
    expect((await readOrder()).items[0].quantity).toBe(2);
    await cancelAction.click();
    await expect(
      cancelForm.getByRole("button", { name: "رجوع", exact: true }),
    ).toBeFocused();
    const [cancelled] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url() === endpoint && response.request().method() === "POST",
      ),
      cancelForm
        .getByRole("button", { name: "تأكيد الإلغاء", exact: true })
        .click(),
    ]);
    expect(cancelled.status()).toBe(200);
    await expect(summary).toBeFocused();
    await expect(cancelAction).toHaveCount(0);
    expect((await readOrder()).status).toBe("cancelled");
  } finally {
    // Return fixture inventory even if an earlier focus assertion failed.
    const latest = await readOrder();
    if (latest.status !== "cancelled") {
      const response = await page.request.post(endpoint, {
        headers,
        data: { action: "cancel", version: latest.version },
      });
      expect(response.status()).toBe(200);
    }
  }
});
