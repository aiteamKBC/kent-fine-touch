import { test, expect, type APIRequestContext } from "@playwright/test";
import { base } from "./support/isolated";

// Buying without an account: the sign-in page offers it, the guest pays cash
// on delivery and follows the order from its private link. On the isolated
// fixture and test backend; the product made here is soft-deleted.
const headers = { Origin: base };

async function createProduct(staff: APIRequestContext, handle: string) {
  const r = await staff.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: `منتج زائر ${handle}`, en: `Guest ${handle}` },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: `local_${handle}`,
          sku: "",
          price: 1800,
          inventory: 5,
          tracker: "local",
          policy: "deny",
          options: [],
          image: "",
          incomplete: false,
        },
      ],
      attributes: {},
      customization: {
        enabled: false,
        name: false,
        text: false,
        logo: false,
        instructions: false,
        limit: 40,
        charge: 0,
        preparation: { ar: "", en: "" },
      },
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).id as string;
}

test("a visitor buys as a guest and follows the order from its link", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const stamp = Date.now();
  const staff = (await browser.newContext()).request;
  await staff.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  const handle = `qa-guest-${stamp}`;
  const productId = await createProduct(staff, handle);
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${base}/ar/product/${handle}`);
    await page
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();

    // Signed out: checkout leads to sign-in, which offers buying as a guest.
    await page.goto(`${base}/ar/checkout`);
    await expect(page).toHaveURL(/\/ar\/login\?next=checkout$/);
    await page.getByRole("link", { name: "المتابعة كزائر بدون حساب" }).click();
    await expect(page).toHaveURL(/\/ar\/checkout\?guest=1$/);
    await expect(page.getByText("تشتري كزائر.")).toBeVisible();
    // Guests pay on delivery only.
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByText("الدفع عند الاستلام").first()).toBeVisible();

    await page.getByLabel("اسم المستلم").fill("زائر الاختبار");
    await page
      .getByLabel("العنوان (الشارع ورقم المبنى)")
      .fill("15 شارع جامعة الدول العربية");
    await page.getByLabel("المدينة / المنطقة").fill("المهندسين");
    await page.getByLabel("المحافظة").selectOption("الجيزة");
    await page.getByLabel("رقم الموبايل (للتوصيل)").fill("01012345678");
    const email = page.getByLabel("البريد الإلكتروني (لتأكيد الطلب ومتابعته)");
    await email.fill("not-an-email");
    await page.getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await email.fill(`qa-guest-${stamp}@example.com`);
    await page.getByRole("button", { name: "تأكيد الطلب" }).click();

    await expect(page).toHaveURL(
      /\/ar\/order-confirmation\?number=\d+&key=[0-9a-f]+$/,
    );
    const link = page.url();
    await expect(page.getByText("أرسلنا تأكيد الطلب")).toBeVisible();
    await expect(page.getByRole("link", { name: "إنشاء حساب" })).toBeVisible();

    // The link opens the order on another device, without an account;
    // a wrong key shows nothing.
    const other = await (await browser.newContext()).newPage();
    await other.goto(link);
    await expect(other.getByText("أرسلنا تأكيد الطلب")).toBeVisible();
    await other.goto(link.replace(/key=[0-9a-f]+/, "key=0000"));
    await expect(other.getByText("أرسلنا تأكيد الطلب")).toHaveCount(0);
    await other.context().close();

    // Staff see the order marked "زائر" (no account).
    const number = new URL(link).searchParams.get("number");
    const staffPage = await (await browser.newContext()).newPage();
    await staffPage.request.post(`${base}/api/preview-session`, {
      headers,
      data: { role: "ADMIN" },
    });
    await staffPage.goto(`${base}/kent_admin`);
    const menu = staffPage.locator(".admin-menu");
    const ordersNav = staffPage
      .getByRole("navigation", { name: "مساحة الإدارة" })
      .getByRole("button", { name: /^الطلبات(?:\s|$)/ });
    await expect(
      menu.or(ordersNav).filter({ visible: true }).first(),
    ).toBeVisible();
    if (await menu.isVisible()) await menu.click();
    await ordersNav.click();
    const row = staffPage.locator("tr", { hasText: `#${number}` });
    await expect(row.getByText("زائر", { exact: true })).toBeVisible();
    await staffPage.context().close();
  } finally {
    await staff.post(`${base}/api/admin/products`, {
      headers,
      data: { id: productId, action: "delete" },
    });
    await context.close();
  }
});
