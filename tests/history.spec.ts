import { test, expect, type APIRequestContext } from "@playwright/test";
import { base } from "./support/isolated";

// Admin › Sales history on the isolated fixture: real orders placed through
// the storefront API, then checked in the three tabs and the Excel export.
const headers = { Origin: base };

async function product(
  staff: APIRequestContext,
  handle: string,
  title: string,
  price: number,
) {
  const r = await staff.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle,
      title: { ar: title, en: "" },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: `local_${handle}`,
          sku: "",
          price,
          inventory: 20,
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
const address = {
  name: "عميل اختبار",
  phone: "01000000000",
  line1: "شارع الاختبار",
  city: "مدينة نصر",
  governorate: "القاهرة",
};
async function buy(customer: APIRequestContext, lines: [string, number][]) {
  const r = await customer.post(`${base}/api/checkout`, {
    headers,
    data: {
      items: lines.map(([variantId, quantity]) => ({
        variantId,
        quantity,
        personalization: {},
      })),
      address,
      paymentMethod: "cod",
    },
  });
  expect(r.status()).toBe(201);
  return (await r.json()).order.number as number;
}

test("sales history shows transactions, customers and best-selling sets from real orders", async ({
  page,
  playwright,
}) => {
  test.setTimeout(150000);
  const stamp = Date.now();
  await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  const staff = page.request;
  const linda = `طقم ليندا للسجل ${stamp}`;
  const flora = `طقم فلورا للسجل ${stamp}`;
  const lindaId = await product(
    staff,
    `qa-history-linda-${stamp}`,
    linda,
    16500,
  );
  const floraId = await product(
    staff,
    `qa-history-flora-${stamp}`,
    flora,
    12000,
  );
  const customers: APIRequestContext[] = [];
  try {
    const people = [
      ["محمد", `qa-history-m-${stamp}@example.com`],
      ["السعيد", `qa-history-s-${stamp}@example.com`],
    ];
    for (const [firstName, email] of people) {
      const c = await playwright.request.newContext();
      expect(
        (
          await c.post(`${base}/api/account/register`, {
            headers,
            data: { firstName, email, password: "Kent-History-2026" },
          })
        ).status(),
      ).toBe(201);
      customers.push(c);
    }
    const [mohamed, saeed] = customers;
    // Mohamed: Linda ×2, then Linda ×1 + Flora ×1. Saeed: Flora ×3 (cancelled), Linda ×1.
    await buy(mohamed, [[`local_qa-history-linda-${stamp}`, 2]]);
    await buy(mohamed, [
      [`local_qa-history-linda-${stamp}`, 1],
      [`local_qa-history-flora-${stamp}`, 1],
    ]);
    const cancelled = await buy(saeed, [
      [`local_qa-history-flora-${stamp}`, 3],
    ]);
    await buy(saeed, [[`local_qa-history-linda-${stamp}`, 1]]);
    expect(
      (
        await staff.post(`${base}/api/admin/orders/${cancelled}`, {
          headers,
          data: { action: "status", status: "cancelled" },
        })
      ).status(),
    ).toBe(200);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${base}/kent_admin`);
    await page
      .getByRole("button", { name: "سجل المبيعات", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "سجل المبيعات" }),
    ).toBeVisible();

    // Products: Linda sold 4 in 3 orders to 2 customers; Flora 1 (cancelled 3 not counted).
    const lindaRow = page.locator("tr", { hasText: linda });
    await expect(lindaRow).toContainText("66,000");
    await expect(lindaRow.locator("td").nth(1)).toContainText("4");
    await expect(lindaRow.locator("td").nth(2)).toHaveText("3");
    await expect(lindaRow.locator("td").nth(3)).toHaveText("2");
    await expect(lindaRow).toContainText("16");
    const floraRow = page.locator("tr", { hasText: flora });
    await expect(floraRow.locator("td").nth(1)).toContainText("1");
    await expect(floraRow).toContainText("19");
    // Best seller ranks above.
    const order = await page.locator("tbody tr").allTextContents();
    expect(order.findIndex((t) => t.includes(linda))).toBeLessThan(
      order.findIndex((t) => t.includes(flora)),
    );
    await expect(
      page.getByText("الطلبات الملغاة أو المرتجعة في هذه الفترة"),
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("history-products-ar.png"),
      fullPage: true,
    });

    // Sold products by default; unsold ones (slow sellers) on request.
    const sold = await page.locator("tbody tr").count();
    await page.getByLabel("المباع فقط").uncheck();
    await expect
      .poll(() => page.locator("tbody tr").count())
      .toBeGreaterThan(sold);
    await page.getByLabel("المباع فقط").check();
    await expect(page.locator("tbody tr")).toHaveCount(sold);

    // Excel export of the products tab.
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "تصدير Excel" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(
      /^kent-history-products-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    const csv = await (
      await file.createReadStream()
    )
      .toArray()
      .then((c) => Buffer.concat(c).toString("utf8"));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(
      `"${linda}","office-sets","Active","4","3","2","66000"`,
    );

    // Customers: what each one bought.
    await page.getByRole("tab", { name: "العملاء" }).click();
    const mRow = page.locator("tr", { hasText: people[0][1] });
    await expect(mRow).toContainText("عميل متكرر");
    await expect(mRow).toContainText(`${linda} × 3`);
    await expect(mRow).toContainText(`${flora} × 1`);
    await expect(mRow).toContainText("61,500");
    const sRow = page.locator("tr", { hasText: people[1][1] });
    await expect(sRow).toContainText(`${linda} × 1`);
    await expect(sRow).not.toContainText(flora);
    await page.screenshot({
      path: test.info().outputPath("history-customers-ar.png"),
      fullPage: true,
    });

    // Transactions: every line, the cancelled one marked.
    await page.getByRole("tab", { name: "المعاملات" }).click();
    await page.getByLabel("بحث في المعاملات").fill(String(stamp));
    await expect(page.locator("tbody tr")).toHaveCount(5);
    await expect(
      page.locator("tr", { hasText: `#${cancelled}` }),
    ).toContainText("ملغي");
    await page.screenshot({
      path: test.info().outputPath("history-transactions-ar.png"),
      fullPage: true,
    });

    // A period before these orders is empty.
    await page.getByRole("button", { name: "فترة محددة" }).click();
    await page.getByLabel("من", { exact: true }).fill("2020-01-01");
    await page.getByLabel("إلى", { exact: true }).fill("2020-01-31");
    await expect(
      page.getByText("لا توجد مبيعات مسجلة في هذه الفترة."),
    ).toBeVisible();

    // Customers cannot read history.
    expect(
      (await mohamed.get(`${base}/api/admin/history/products`)).status(),
    ).toBe(403);
  } finally {
    for (const id of [lindaId, floraId])
      await staff.post(`${base}/api/admin/products`, {
        headers,
        data: { id, action: "delete" },
      });
    await Promise.all(customers.map((c) => c.dispose()));
  }
});
