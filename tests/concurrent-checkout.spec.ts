import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

// Several customers checking out at the same moment must all succeed: on
// SQLite each write waits its turn instead of failing with "database is
// locked". Runs on the isolated fixture; created products are soft-deleted.
const headers = { Origin: base };
const customers = 8;

test("simultaneous checkouts all succeed", async ({ playwright }) => {
  test.setTimeout(150000);
  const stamp = Date.now();
  const staff = await playwright.request.newContext();
  await staff.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "SUPER_ADMIN" },
  });
  // Two different products, plus one product several people buy at once.
  const handles = [`qa-rush-a-${stamp}`, `qa-rush-b-${stamp}`];
  const ids: string[] = [];
  const contexts = [];
  try {
    for (const handle of handles) {
      const r = await staff.post(`${base}/api/admin/products`, {
        headers,
        data: {
          handle,
          title: { ar: `طقم اختبار الزحمة ${handle}`, en: "" },
          description: { ar: "", en: "" },
          status: "Active",
          category: "office-sets",
          images: [],
          variants: [
            {
              id: `local_${handle}`,
              sku: "",
              price: 2500,
              inventory: 50,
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
            limit: 30,
            charge: 0,
            preparation: { ar: "", en: "" },
          },
        },
      });
      expect(r.status()).toBe(200);
      ids.push((await r.json()).id);
    }
    for (let i = 0; i < customers; i++) {
      const context = await playwright.request.newContext();
      contexts.push(context);
      expect(
        (
          await context.post(`${base}/api/account/register`, {
            headers,
            data: {
              firstName: `عميل ${i}`,
              email: `qa-rush-${stamp}-${i}@example.com`,
              password: "Kent-Rush-Test-2026",
            },
          })
        ).status(),
      ).toBe(201);
    }
    const results = await Promise.all(
      contexts.map((context, i) =>
        context.post(`${base}/api/checkout`, {
          headers,
          data: {
            items: [{ variantId: `local_${handles[i % 2]}`, quantity: 1 }],
            paymentMethod: "cod",
            address: {
              name: `عميل ${i}`,
              phone: "01012345678",
              line1: "عنوان اختبار",
              city: "مدينة اختبار",
              governorate: "القاهرة",
            },
          },
        }),
      ),
    );
    const statuses = results.map((r) => r.status());
    expect(statuses).toEqual(Array(customers).fill(201));
    const numbers = await Promise.all(
      results.map(async (r) => (await r.json()).order.number as number),
    );
    expect(new Set(numbers).size).toBe(customers);
    // Stock went down once per order.
    const products = (
      await (await staff.get(`${base}/api/admin/products`)).json()
    ).products as { id: string; variants: { inventory: number }[] }[];
    for (const id of ids)
      expect(products.find((p) => p.id === id)!.variants[0].inventory).toBe(
        50 - customers / 2,
      );
  } finally {
    for (const context of contexts) await context.dispose();
    for (const id of ids)
      await staff.post(`${base}/api/admin/products`, {
        headers,
        data: { id, action: "delete" },
      });
    await staff.dispose();
  }
});
