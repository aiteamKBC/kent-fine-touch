import { test, expect, type APIRequestContext } from "@playwright/test";
import type {
  AdminProduct,
  CardProduct,
  Category,
} from "../frontend/src/lib/model";
import { base } from "./support/isolated";

// Customer accounts, checkout and staff order management, end to end, on the
// isolated fixture and test backend. Created products are soft-deleted.
const headers = { Origin: base };
async function staff(request: APIRequestContext) {
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
}
async function createProduct(
  request: APIRequestContext,
  handle: string,
  {
    category = "office-sets",
    withOptions = false,
    title = `طقم اختبار الطلبات ${handle}`,
  }: {
    category?: Category;
    withOptions?: boolean;
    title?: string;
  } = {},
) {
  const variant = {
    id: `local_${handle}`,
    sku: "",
    price: 2500,
    inventory: 3,
    tracker: "local",
    policy: "deny",
    options: withOptions ? [{ name: "اللون", value: "بني" }] : [],
    image: "",
    incomplete: false,
  };
  const r = await request.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: title, en: "" },
      description: { ar: "", en: "" },
      status: "Active",
      category,
      images: [],
      variants: withOptions
        ? [
            variant,
            {
              ...variant,
              id: `${variant.id}_black`,
              price: 2900,
              options: [{ name: "اللون", value: "أسود" }],
            },
            {
              ...variant,
              id: `${variant.id}_white`,
              inventory: 0,
              options: [{ name: "اللون", value: "أبيض" }],
            },
          ]
        : [variant],
      attributes: {},
      customization: {
        enabled: true,
        name: true,
        text: false,
        logo: false,
        instructions: false,
        limit: 30,
        charge: 100,
        preparation: { ar: "", en: "" },
      },
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).id as string;
}
const inventory = async (request: APIRequestContext, id: string) =>
  (
    (await (await request.get(`${base}/api/admin/products`)).json())
      .products as AdminProduct[]
  ).find((p) => p.id === id)!.variants[0].inventory;

test("a customer registers at checkout, orders, and staff process the order", async ({
  page,
  browser,
  playwright,
}) => {
  test.setTimeout(180000);
  const stamp = Date.now();
  const handle = `qa-order-${stamp}`;
  const email = `qa-${stamp}@example.com`;
  const admin = await browser.newContext();
  const staffPage = await admin.newPage();
  await staff(staffPage.request);
  const productId = await createProduct(staffPage.request, handle);
  try {
    // Buying needs an account: signed-out visitors are sent to sign in.
    const anonymous = await playwright.request.newContext();
    expect(
      (
        await anonymous.post(`${base}/api/checkout`, {
          headers,
          data: { items: [] },
        })
      ).status(),
    ).toBe(401);
    const checkout = await anonymous.get(`${base}/ar/checkout`, {
      maxRedirects: 0,
    });
    expect(checkout.status()).toBe(307);
    expect(checkout.headers().location).toContain("/ar/login?next=checkout");
    // "My orders" also asks to sign in, then returns to the orders.
    const orders = await anonymous.get(`${base}/ar/tracking`, {
      maxRedirects: 0,
    });
    expect(orders.headers().location).toContain(
      "/ar/login?next=account/orders",
    );

    // Bag with personalization.
    await page.goto(`${base}/ar/product/${handle}`);
    await page
      .getByRole("button", { name: /^(تخصيص|تعديل)$/ })
      .first()
      .click();
    await page.getByLabel("الاسم للنقش").fill("Kent Board");
    await page.getByRole("button", { name: "حفظ التخصيص" }).click();
    await page
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    await page.goto(`${base}/ar/checkout`);
    await expect(page).toHaveURL(/\/ar\/login\?next=checkout/);
    await expect(page.getByText("سجّل الدخول لإتمام الشراء")).toBeVisible();
    await page.getByRole("link", { name: /إنشاء حساب/ }).click();
    // Wait until the sign-up form is interactive (React attached), so the
    // submit click below is not lost on a page still loading its scripts.
    await page.waitForFunction(() => {
      const form = document.querySelector(".auth-panel form");
      return (
        !!form &&
        location.pathname.endsWith("/register") &&
        Object.keys(form).some((k) => k.startsWith("__reactProps"))
      );
    });
    await page.locator(".auth-panel").getByLabel("الاسم الأول").fill("محمد");
    await page.locator(".auth-panel").getByLabel("اسم العائلة").fill("السعيد");
    const emailInput = page
      .locator(".auth-panel")
      .getByLabel("البريد الإلكتروني");
    await emailInput.fill("customer@localhost");
    await page
      .locator(".auth-panel")
      .getByLabel("كلمة المرور", { exact: true })
      .fill("Kent-Order-Test-2026");
    const registrationPhone = page
      .locator(".auth-panel")
      .getByLabel("رقم الموبايل (للتوصيل)");
    await registrationPhone.fill("01234567");
    const register = page.getByRole("button", { name: "إنشاء حساب" });
    await register.click();
    await expect(emailInput).toBeFocused();
    await expect(emailInput).toHaveAttribute("aria-invalid", "true");
    await expect(registrationPhone).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByText("اكتب بريدًا إلكترونيًا بصيغة صحيحة", { exact: false }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/ar\/register\?next=checkout/);
    await emailInput.fill(email);
    await registrationPhone.fill("+٢٠ ١٠ ١٢٣٤ ٥٦٧٨");
    await register.click();

    // Checkout: delivery, cash on delivery only. The store charges no
    // shipping, so there is no shipping row or note.
    await expect(page).toHaveURL(/\/ar\/checkout$/);
    await expect(page.getByText("راجع بياناتك وأكّد طلبك.")).toBeVisible();
    // No promise of a call anywhere in checkout.
    await expect(page.getByText(/سنتصل بك|سنتواصل معك/)).toHaveCount(0);
    await expect(page.getByText("الشحن", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/الشحن مجاني|تكلفة الشحن/)).toHaveCount(0);
    // One payment method: shown as a fact, not as a one-option list.
    await expect(page.getByText("الدفع عند الاستلام")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "ملخص الطلب" }),
    ).toBeVisible();
    await expect(page.getByRole("radio", { name: /بطاقة فيزا/ })).toHaveCount(
      0,
    );
    // Cash on delivery is the only payment: no list of other methods.
    await expect(page.getByText("طرق دفع غير متاحة حاليًا")).toHaveCount(0);
    await expect(page.getByText("بطاقة فيزا / ماستركارد")).toHaveCount(0);
    await page
      .getByLabel("العنوان (الشارع ورقم المبنى)")
      .fill("15 شارع جامعة الدول العربية");
    await page.getByLabel("المدينة / المنطقة").fill("المهندسين");
    await page.getByLabel("المحافظة").selectOption("الجيزة");
    const deliveryPhone = page.getByLabel("رقم الموبايل (للتوصيل)");
    const confirm = page.getByRole("button", { name: "تأكيد الطلب" });
    await expect(deliveryPhone).toHaveValue("01012345678");
    await deliveryPhone.fill("01234567");
    await confirm.click();
    await expect(deliveryPhone).toBeFocused();
    await expect(deliveryPhone).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/ar\/checkout$/);
    expect(await inventory(staffPage.request, productId)).toBe(3);
    await deliveryPhone.fill("01012345678");
    // Total: 2,500 × 1. Personalization is free, even though this product
    // still stores an old 100 charge. The line and the order total.
    await expect(page.locator("aside").getByText("2,500")).toHaveCount(2);
    await expect(page.locator("aside").getByText("2,600")).toHaveCount(0);
    await page.screenshot({
      path: test.info().outputPath("checkout-ar.png"),
      fullPage: true,
    });
    const desktop = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: test.info().outputPath("checkout-mobile-ar.png"),
      fullPage: true,
    });
    await page.setViewportSize(desktop);
    await confirm.click();

    await expect(page).toHaveURL(/order-confirmation\?number=\d+/);
    await expect(
      page.getByRole("heading", { name: "شكرًا لك! تم استلام طلبك" }),
    ).toBeVisible();
    // No confirmation call and no "not paid yet" wording on this page.
    await expect(page.getByText("مكالمة التأكيد")).toHaveCount(0);
    await expect(page.getByText("لم يُدفع")).toHaveCount(0);
    await expect(page.getByText("سنتواصل معك", { exact: false })).toHaveCount(
      0,
    );
    await expect(page.getByText("Kent Board")).toBeVisible();
    const number = Number(new URL(page.url()).searchParams.get("number"));
    await page.screenshot({
      path: test.info().outputPath("order-confirmation-ar.png"),
      fullPage: true,
    });
    // The bag is emptied and stock was taken.
    expect(await page.evaluate(() => localStorage.getItem("kent-cart"))).toBe(
      "[]",
    );
    expect(await inventory(staffPage.request, productId)).toBe(2);

    // Account: the order and the saved address.
    await page.goto(`${base}/ar/account/orders`);
    const customerNotice = page.getByText("ألغى المتجر هذا الطلب.", {
      exact: true,
    });
    await expect(page.getByText(`طلب #${number}`)).toBeVisible();
    await expect(customerNotice).toHaveCount(0);
    await page.getByText(`طلب #${number}`).click();
    await expect(page.getByText("قيد المراجعة").first()).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("account-orders-ar.png"),
      fullPage: true,
    });
    await page.goto(`${base}/ar/account/addresses`);
    await expect(page.getByText("15 شارع جامعة الدول العربية")).toBeVisible();

    // Privacy: another customer sees nothing of it; a forged cookie is refused.
    const other = await playwright.request.newContext();
    expect(
      (
        await other.post(`${base}/api/account/register`, {
          headers,
          data: {
            email: `qa-other-${stamp}@example.com`,
            password: "Another-Order-2026",
            firstName: "سعيد",
          },
        })
      ).status(),
    ).toBe(201);
    expect(
      (await other.get(`${base}/api/account/orders/${number}`)).status(),
    ).toBe(404);
    expect((await other.get(`${base}/api/admin/orders`)).status()).toBe(403);
    const cookies = await page.context().cookies();
    const session = cookies.find((c) => c.name === "kent-customer")!;
    const forged = await playwright.request.newContext({
      extraHTTPHeaders: {
        Cookie: `kent-customer=${session.value.replace(/.$/, (c) => (c === "0" ? "1" : "0"))}`,
      },
    });
    expect((await forged.get(`${base}/api/account/me`)).status()).toBe(401);
    // Cross-site form posts are refused.
    expect(
      (
        await page.request.post(`${base}/api/account/addresses`, {
          headers: { Origin: "https://attacker.example" },
          data: {},
        })
      ).status(),
    ).toBe(403);
    await Promise.all([anonymous.dispose(), other.dispose(), forged.dispose()]);

    // Staff (Admin): the order appears, is confirmed, and the customer history
    // counts it. Deleting is for the Super Admin only.
    await staffPage.goto(`${base}/kent_admin`);
    const menu = staffPage.locator(".admin-menu");
    if (await menu.isVisible()) await menu.click();
    const ordersNav = staffPage
      .getByRole("navigation", { name: "مساحة الإدارة" })
      .getByRole("button", { name: /^الطلبات(?:\s|$)/ });
    await expect(ordersNav).toBeVisible();
    await ordersNav.click();
    const orderNumberButton = staffPage.getByRole("button", {
      name: `#${number}`,
      exact: true,
    });
    const deleteOrder = staffPage.getByRole("button", {
      name: `حذف الطلب #${number}`,
    });
    await expect(orderNumberButton).toBeVisible();
    await expect(deleteOrder).toHaveCount(0);
    const deleteByApi = () =>
      staffPage.request.post(`${base}/api/admin/orders/${number}`, {
        headers,
        data: { action: "delete", confirm: true },
      });
    expect((await deleteByApi()).status()).toBe(403);
    await orderNumberButton.click();
    const drawer = staffPage.getByRole("dialog", { name: `طلب #${number}` });
    await expect(drawer.getByText("محمد السعيد").first()).toBeVisible();
    await expect(drawer.getByText("التخصيص المطلوب")).toBeVisible();
    await expect(drawer.getByText("Kent Board")).toBeVisible();
    // Staff names, not role codes, and no internal option name.
    await expect(drawer.getByText("SUPER_ADMIN")).toHaveCount(0);
    await expect(drawer.getByText("Default Title")).toHaveCount(0);
    // Order details escape the page's watermark stacking context: the sticky
    // header cannot cover the modal or receive keyboard/pointer interaction.
    await expect(drawer).toHaveJSProperty("open", true);
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 375, height: 667 },
      { width: 667, height: 375 },
    ]) {
      await staffPage.setViewportSize(viewport);
      await expect
        .poll(async () =>
          drawer.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            return Math.abs(rect.top + rect.height / 2 - innerHeight / 2);
          }),
        )
        .toBeLessThan(2);
      const bounds = (await drawer.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(12);
      expect(bounds.y).toBeGreaterThanOrEqual(15);
      expect(bounds.width).toBeLessThanOrEqual(viewport.width - 24);
      expect(bounds.height).toBeLessThanOrEqual(viewport.height - 30);
      expect(
        await drawer.evaluate((element) => ({
          modal: element.matches(":modal"),
          headerBlocked: element.contains(document.elementFromPoint(20, 20)),
          noOverflow: element.scrollWidth <= element.clientWidth,
        })),
      ).toEqual({ modal: true, headerBlocked: true, noOverflow: true });
      await drawer
        .getByRole("button", { name: "إغلاق" })
        .click({ trial: true });
      await drawer
        .getByRole("button", { name: "تأكيد الطلب" })
        .click({ trial: true });
      await staffPage.screenshot({
        path: test.info().outputPath(`order-dialog-${viewport.width}.png`),
      });
    }
    await drawer.getByRole("button", { name: "إغلاق" }).focus();
    await staffPage.keyboard.press("Shift+Tab");
    // Native dialogs may visit the browser chrome at the tab boundary, but
    // no control behind the modal may receive focus.
    expect(
      await drawer.evaluate(
        (element) =>
          !document.hasFocus() || element.contains(document.activeElement),
      ),
    ).toBe(true);
    await staffPage.keyboard.press("Shift+Tab");
    expect(
      await drawer.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await staffPage.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(orderNumberButton).toBeFocused();
    await staffPage.setViewportSize({ width: 1440, height: 900 });
    await orderNumberButton.click();
    await staffPage.mouse.click(20, 20);
    await expect(drawer).toHaveCount(0);
    await orderNumberButton.click();
    await drawer.getByRole("button", { name: "إضافة ملاحظة داخلية" }).click();
    await drawer
      .getByLabel("ملاحظة داخلية (اختياري)")
      .fill("تم الاتصال بالعميل");
    await drawer.getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(drawer.getByText("تم التأكيد").first()).toBeVisible();
    await expect(drawer.getByText("تم الاتصال بالعميل")).toBeVisible();
    await staffPage.screenshot({
      path: test.info().outputPath("admin-order-ar.png"),
    });
    await drawer.getByRole("button", { name: "إغلاق" }).click();

    await staffPage
      .getByRole("button", { name: "العملاء", exact: true })
      .click();
    const row = staffPage.locator("tr", { hasText: email });
    await expect(row).toContainText("2,500");
    await row.getByRole("button").first().click();
    await expect(
      staffPage.getByText(`طقم اختبار الطلبات ${handle}`).first(),
    ).toBeVisible();
    await expect(staffPage.getByText("1 قطعة · 1 طلب")).toBeVisible();
    await staffPage.screenshot({
      path: test.info().outputPath("admin-customer-ar.png"),
      fullPage: true,
    });
    await staffPage
      .getByRole("dialog")
      .getByRole("button", { name: "إغلاق" })
      .click();

    // The sale counts while the order is open.
    const counted = async () =>
      (
        (await (
          await staffPage.request.get(
            `${base}/api/admin/history/transactions?q=${number}`,
          )
        ).json()) as { rows: { order: number; counted: boolean }[] }
      ).rows
        .filter((r) => r.order === number)
        .map((r) => r.counted);
    expect(await counted()).toEqual([true]);

    // Super Admin deletes the confirmed (not yet shipped) order.
    expect(
      (
        await staffPage.request.post(`${base}/api/preview-session`, {
          headers,
          data: { role: "SUPER_ADMIN" },
        })
      ).ok(),
    ).toBeTruthy();
    await staffPage.goto(`${base}/kent_admin?section=orders`);
    await expect(staffPage.getByRole("columnheader").last()).toHaveText(
      "الإجراءات",
    );
    await expect(deleteOrder).toBeVisible();
    await deleteOrder.click();
    const deleteConfirmation = staffPage.getByRole("alertdialog", {
      name: `حذف الطلب #${number}؟`,
    });
    await expect(deleteConfirmation).toContainText("فسيُلغى");
    const goBack = deleteConfirmation.getByRole("button", { name: "رجوع" });
    await expect(goBack).toBeFocused();
    await goBack.click();
    await expect(deleteConfirmation).toBeHidden();
    await expect(deleteOrder).toBeFocused();
    expect(await inventory(staffPage.request, productId)).toBe(2);
    await deleteOrder.click();
    await deleteConfirmation
      .getByRole("button", { name: "تأكيد الحذف" })
      .click();
    await expect(deleteConfirmation).toBeHidden();
    const deleteToast = staffPage
      .getByRole("status")
      .filter({ hasText: "تم الحذف بنجاح" });
    await expect(deleteToast).toBeVisible();
    await expect(deleteToast).toContainText(`#${number}`);
    await expect(deleteToast).toHaveCSS("position", "fixed");
    const toastBounds = await deleteToast.boundingBox();
    expect(toastBounds?.y).toBeLessThan(100);
    expect(toastBounds?.width).toBeLessThan(320);
    await expect(deleteToast).toBeHidden({ timeout: 3000 });
    await expect(orderNumberButton).toHaveCount(0);
    // The list reloads by itself; there is no refresh button.
    await expect(
      staffPage.getByRole("button", { name: "تحديث", exact: true }),
    ).toHaveCount(0);
    await staffPage.waitForResponse(
      (response) =>
        response.url().startsWith(`${base}/api/admin/orders?`) && response.ok(),
      { timeout: 15000 },
    );
    await expect(orderNumberButton).toHaveCount(0);

    // The order is really cancelled: stock back once, out of sales, history kept.
    const deleted = (
      await (
        await staffPage.request.get(`${base}/api/admin/orders/${number}`)
      ).json()
    ).order as { status: string; events: { kind: string }[] };
    expect(deleted.status).toBe("cancelled");
    expect(deleted.events.map((e) => e.kind)).toEqual([
      "placed",
      "status",
      "status",
      "staff_deleted",
    ]);
    expect(await inventory(staffPage.request, productId)).toBe(3);
    expect((await deleteByApi()).status()).toBe(200); // repeated: no change
    expect(await inventory(staffPage.request, productId)).toBe(3);
    expect(await counted()).toEqual([false]);

    // The customer sees it cancelled by the store and can no longer change it.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/ar/account/orders`);
    // Closed, the card already says who cancelled it.
    await expect(
      page.getByText("ملغي من المتجر", { exact: true }),
    ).toBeVisible();
    await expect(customerNotice).toBeHidden();
    await page.getByText(`طلب #${number}`).click();
    await expect(customerNotice).toBeVisible();
    await expect(
      page.getByRole("button", { name: "تعديل المنتجات" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "إلغاء الطلب", exact: true }),
    ).toHaveCount(0);
    // A record: no payment line, no totals box, the address on one line.
    await expect(page.getByText("لن يتم تحصيل", { exact: false })).toHaveCount(
      0,
    );
    await expect(page.getByText("ملخص الطلب")).toHaveCount(0);
    await expect(page.getByText(/التوصيل إلى:.*المهندسين/)).toBeVisible();
    await expect(page.getByText("يُحدد عند التأكيد")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: test.info().outputPath("account-order-cancelled-by-store-ar.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: test
        .info()
        .outputPath("account-order-cancelled-by-store-desktop-ar.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    // Nor from another device signed in to the same account.
    const otherDevice = await browser.newContext();
    const signIn = await otherDevice.request.post(`${base}/api/account/login`, {
      headers,
      data: { email, password: "Kent-Order-Test-2026" },
    });
    expect(signIn.status()).toBe(200);
    const mine = (
      await (
        await otherDevice.request.get(`${base}/api/account/orders/${number}`)
      ).json()
    ).order as { version: string; cancelledBy: string; selfService: object };
    expect(mine.cancelledBy).toBe("store");
    expect(mine.selfService).toEqual({ edit: false, cancel: false });
    const refused = await otherDevice.request.post(
      `${base}/api/account/orders/${number}`,
      { headers, data: { action: "cancel", version: mine.version } },
    );
    expect(refused.status()).toBe(409);
    await otherDevice.close();
    expect(await inventory(staffPage.request, productId)).toBe(3);

    // "Order again" puts the products, with their personalization, in the bag.
    await page.getByRole("button", { name: "اطلب المنتجات مرة أخرى" }).click();
    // The bag page may compile on first visit in the test server.
    await expect(page).toHaveURL(/\/ar\/cart$/, { timeout: 30000 });
    await expect(
      page.getByText(`طقم اختبار الطلبات ${handle}`).first(),
    ).toBeVisible();
    await expect(page.getByText("Kent Board").first()).toBeVisible();
    await page.goto(`${base}/ar/account/orders`);

    // Signing out ends the session.
    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/ar\/login/);
    await page.goto(`${base}/ar/account`);
    await expect(page).toHaveURL(/\/ar\/login\?next=account/);
  } finally {
    await staffPage.request.post(`${base}/api/admin/products`, {
      headers,
      data: { id: productId, action: "delete" },
    });
    await admin.close();
  }
});

test("customers manage products and delivery and cancel from their own order", async ({
  page,
  playwright,
}) => {
  const stamp = Date.now();
  const handles = [`qa-edit-first-${stamp}`, `qa-edit-second-${stamp}`];
  const admin = await playwright.request.newContext();
  await staff(admin);
  const ids: string[] = [];
  try {
    ids.push(
      await createProduct(admin, handles[0], { title: "طقم مكتب تجريبي" }),
    );
    ids.push(
      await createProduct(admin, handles[1], {
        category: "review",
        withOptions: true,
      }),
    );
    const registration = await page.request.post(
      `${base}/api/account/register`,
      {
        headers,
        data: {
          firstName: "عميل اختبار",
          email: `qa-edit-${stamp}@example.com`,
          password: "Kent-Order-Test-2026",
        },
      },
    );
    expect(registration.status()).toBe(201);
    const created = await page.request.post(`${base}/api/checkout`, {
      headers,
      data: {
        items: [
          {
            variantId: `local_${handles[0]}`,
            quantity: 1,
            personalization: { name: "Kent Board" },
          },
        ],
        paymentMethod: "cod",
        address: {
          name: "عميل اختبار",
          phone: "01012345678",
          line1: "عنوان اختبار",
          city: "مدينة اختبار",
          governorate: "القاهرة",
        },
      },
    });
    expect(created.status()).toBe(201);
    const { order: initial } = await created.json();
    const orderUrl = `${base}/api/account/orders/${initial.number}`;
    expect(
      (
        await page.request.post(orderUrl, {
          headers: { Origin: "https://example.test" },
          data: { action: "cancel", version: initial.version },
        })
      ).status(),
    ).toBe(403);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/ar/account/orders`);
    await expect(
      page.getByRole("heading", { name: "طلباتي", level: 1 }),
    ).toBeVisible();
    const orderNumber = page.getByText(`طلب #${initial.number}`, {
      exact: true,
    });
    await orderNumber.click();
    await page.getByRole("button", { name: "تعديل العنوان" }).click();
    const delivery = page.getByRole("form", {
      name: "تعديل عنوان التوصيل والموبايل",
    });
    await delivery.getByLabel("رقم الموبايل (للتوصيل)").fill("01234567");
    await delivery.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(delivery.getByLabel("رقم الموبايل (للتوصيل)")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await delivery.getByLabel("رقم الموبايل (للتوصيل)").fill("01234567890");
    await delivery
      .getByLabel("العنوان (الشارع ورقم المبنى)")
      .fill("عنوان التوصيل المعدل");
    const deliverySaved = page.waitForResponse(
      (response) =>
        response.url() === orderUrl && response.request().method() === "POST",
    );
    await delivery.getByRole("button", { name: "حفظ التغييرات" }).click();
    expect((await deliverySaved).ok()).toBeTruthy();
    await expect(
      page.getByText("عنوان التوصيل المعدل", { exact: true }),
    ).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 960 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const orderCard = page.locator("details").filter({ has: orderNumber });
    expect((await orderCard.boundingBox())?.width).toBeLessThan(960);
    await page.screenshot({
      path: test.info().outputPath("my-orders-desktop.png"),
    });
    await page.getByRole("button", { name: "تعديل المنتجات" }).click();
    const editor = page.getByRole("form", { name: "تعديل المنتجات" });
    await expect(editor).toBeVisible();
    await expect(
      orderCard.getByRole("heading", { name: "ملخص الطلب" }),
    ).toBeHidden();
    await page.screenshot({
      path: test.info().outputPath("edit-order-desktop.png"),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: test.info().outputPath("edit-order-mobile.png"),
    });
    await editor.getByRole("spinbutton", { name: /كمية/ }).fill("2");
    const browse = editor.getByRole("button", { name: "تصفّح المنتجات" });
    await browse.click();
    const picker = page.getByRole("dialog", {
      name: "اختر منتجًا لإضافته إلى الطلب",
    });
    await expect(picker.getByRole("article")).toHaveCount(12);
    await picker.getByRole("button", { name: "عرض المزيد" }).click();
    await expect(picker.getByRole("article")).toHaveCount(24);
    const listed = page.waitForResponse(
      (response) =>
        response
          .url()
          .includes("/api/account/orders/items?category=office-sets") &&
        response.ok(),
    );
    await picker.getByRole("button", { name: "أطقم المكتب" }).click();
    const { products } = (await (await listed).json()) as {
      products: CardProduct[];
    };
    const sample = products.find(
      (product) => product.id === "prd_4dde9cd9fa92c0109d65",
    )!;
    const setCard = picker.getByRole("article", {
      name: sample.title.ar,
      exact: true,
    });
    await setCard.locator("img").click();
    const details = page.getByRole("dialog", {
      name: "تفاصيل المنتج",
      exact: true,
    });
    await expect(
      details.getByRole("list", { name: "محتويات الطقم" }),
    ).toContainText("مسند المكتب");
    await expect(
      details
        .getByRole("region", { name: "المقاسات والتفاصيل" })
        .locator("img")
        .first(),
    ).toBeVisible();
    await details
      .getByRole("button", { name: "عرض الصورة بالحجم الكامل", exact: true })
      .click();
    const viewer = page.getByRole("dialog", {
      name: "عرض الصورة بالحجم الكامل",
      exact: true,
    });
    await expect(viewer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(details).toBeVisible();
    await details.screenshot({
      path: test.info().outputPath("order-product-details-mobile.png"),
    });
    await details.getByRole("button", { name: "الرجوع للمنتجات" }).click();
    await expect(
      picker.getByRole("button", { name: "أطقم المكتب" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      setCard.getByRole("button", { name: /عرض التفاصيل/ }),
    ).toBeFocused();

    await picker.getByRole("button", { name: "ستاندات كريستال" }).click();
    const photo = picker.locator("article img").first();
    await expect(photo).toBeVisible();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(
      picker.getByRole("button", { name: "ستاندات كريستال" }),
    ).toHaveAttribute("aria-pressed", "true");
    await picker.screenshot({
      path: test.info().outputPath("order-products-mobile.png"),
    });
    await page.setViewportSize({ width: 1440, height: 960 });
    await picker.screenshot({
      path: test.info().outputPath("order-products-desktop.png"),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await picker.getByRole("searchbox").fill("منتج غير موجود 12345");
    await picker.getByRole("searchbox").press("Enter");
    await expect(
      picker.getByText("لا توجد منتجات متاحة بهذا الاختيار."),
    ).toBeVisible();
    await picker.getByRole("searchbox").clear();
    await picker.getByRole("button", { name: "منتجات أخرى" }).click();
    const card = picker.getByRole("article", {
      name: `طقم اختبار الطلبات ${handles[1]}`,
    });
    await card.getByRole("button", { name: /عرض التفاصيل/ }).click();
    const add = details.getByRole("button", { name: "أضف للطلب" });
    await expect(add).toBeDisabled();
    const options = details.getByRole("combobox");
    await expect(options.locator("option")).toHaveCount(3);
    await options.selectOption(`local_${handles[1]}_black`);
    await expect(
      details.getByRole("paragraph").filter({ hasText: "2,900" }),
    ).toBeVisible();
    await options.selectOption(`local_${handles[1]}`);
    await add.click();
    await expect(
      details.getByRole("status").filter({ hasText: "أُضيف" }),
    ).toBeVisible();
    expect(
      (await (await page.request.get(orderUrl)).json()).order.items,
    ).toHaveLength(1);
    expect(
      await details.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBeTruthy();
    await details.getByRole("button", { name: "العودة للطلب" }).click();
    await expect(picker).toBeHidden();
    await expect(browse).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await editor.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(editor).toBeHidden();
    await expect(
      page.getByText(`طقم اختبار الطلبات ${handles[1]}`, { exact: true }),
    ).toBeVisible();
    const updated = (await (await page.request.get(orderUrl)).json()).order;
    expect(
      updated.items.map((item: { quantity: number }) => item.quantity),
    ).toEqual([2, 1]);
    expect(updated.total).toBe(7500); // personalization is free
    expect(await inventory(admin, ids[0])).toBe(1);
    expect(await inventory(admin, ids[1])).toBe(2);

    await page
      .getByRole("button", { name: "إلغاء الطلب", exact: true })
      .click();
    await page.getByRole("button", { name: "رجوع", exact: true }).click();
    expect((await (await page.request.get(orderUrl)).json()).order.status).toBe(
      "pending",
    );
    await page
      .getByRole("button", { name: "إلغاء الطلب", exact: true })
      .click();
    await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
    // A small popup at the top of the page, not a full-width banner.
    const cancelledPopup = page
      .getByRole("status")
      .filter({ hasText: "تم إلغاء الطلب." });
    await expect(cancelledPopup).toBeVisible();
    await expect(cancelledPopup).toHaveCSS("position", "fixed");
    const cancelledBox = (await cancelledPopup.boundingBox())!;
    expect(cancelledBox.y).toBeLessThan(200);
    expect(cancelledBox.width).toBeLessThan(320);
    await page.screenshot({
      path: test.info().outputPath("account-order-cancelled-popup.png"),
    });
    await expect(cancelledPopup).toBeHidden({ timeout: 4000 });
    await expect(
      page.getByRole("button", { name: "تعديل المنتجات" }),
    ).toHaveCount(0);
    expect(await inventory(admin, ids[0])).toBe(3);
    expect(await inventory(admin, ids[1])).toBe(3);
    const staffOrder = (
      await (
        await admin.get(`${base}/api/admin/orders/${initial.number}`)
      ).json()
    ).order;
    expect(staffOrder.status).toBe("cancelled");
    expect(
      staffOrder.events.map((event: { kind: string }) => event.kind),
    ).toEqual(["placed", "delivery_edited", "items_edited", "status"]);

    // The cancelled order can be removed from "My orders"; the store keeps it.
    // The button is on the closed card; using it does not open the card.
    await page.reload();
    const remove = page.getByRole("button", {
      name: `حذف الطلب #${initial.number} من طلباتي`,
    });
    await remove.click();
    await expect(page.getByText("ألغيت هذا الطلب.")).toBeHidden();
    await page.screenshot({
      path: test.info().outputPath("account-order-remove-confirm.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "رجوع", exact: true }).click();
    await expect(page.getByText(`طلب #${initial.number}`)).toBeVisible();
    await remove.click();
    await page.getByRole("button", { name: "تأكيد الحذف" }).click();
    // A small popup near the top of the screen, not the footer.
    const removedPopup = page
      .getByRole("status")
      .filter({ hasText: "تم حذف الطلب بنجاح" });
    await expect(removedPopup).toBeVisible();
    await expect(removedPopup).toHaveCSS("position", "fixed");
    const popupBox = (await removedPopup.boundingBox())!;
    expect(popupBox.y).toBeLessThan(200);
    expect(popupBox.width).toBeLessThan(320);
    await page.screenshot({
      path: test.info().outputPath("account-order-removed-popup.png"),
    });
    await expect(removedPopup).toBeHidden({ timeout: 4000 });
    await expect(page.getByText(`طلب #${initial.number}`)).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(`طلب #${initial.number}`)).toHaveCount(0);
    const kept = (
      await (
        await admin.get(`${base}/api/admin/orders/${initial.number}`)
      ).json()
    ).order;
    expect(kept.status).toBe("cancelled");
    expect(kept.events.map((e: { kind: string }) => e.kind)).toContain(
      "customer_hidden",
    );
  } finally {
    for (const id of ids)
      await admin.post(`${base}/api/admin/products`, {
        headers,
        data: { id, action: "delete" },
      });
    await admin.dispose();
  }
});

test("Arabic sign-in errors, registration and mobile account layout", async ({
  page,
}) => {
  await page.goto(`${base}/ar/login`);
  await page
    .locator(".auth-panel")
    .getByLabel("البريد الإلكتروني")
    .fill("nobody@example.com");
  await page
    .locator(".auth-panel")
    .getByLabel("كلمة المرور", { exact: true })
    .fill("wrong-password");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page.locator(".auth-panel").getByRole("alert")).toHaveText(
    "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  );
  await page.goto(`${base}/ar/register`);
  await page.locator(".auth-panel").getByLabel("الاسم الأول").fill("Sara");
  await page
    .locator(".auth-panel")
    .getByLabel("البريد الإلكتروني")
    .fill(`qa-en-${Date.now()}@example.com`);
  await page.locator(".auth-panel").getByLabel("كلمة المرور").fill("12345678");
  await page.getByRole("button", { name: "إنشاء حساب" }).click();
  await expect(page.locator(".auth-panel").getByRole("alert")).toHaveText(
    "راجع الحقول المحددة.",
  );
  await page
    .locator(".auth-panel")
    .getByLabel("كلمة المرور")
    .fill("Kent-English-2026");
  await page.getByRole("button", { name: "إنشاء حساب" }).click();
  await expect(page).toHaveURL(/\/ar\/account$/);
  await expect(
    page
      .getByRole("navigation", { name: "حسابي" })
      .getByRole("link", { name: "طلباتي" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/ar/account/orders`);
  await expect(page.getByText("لم تقم بأي طلب بعد.")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: test.info().outputPath("account-mobile-ar.png"),
    fullPage: true,
  });
});
