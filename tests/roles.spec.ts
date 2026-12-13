import { test, expect } from "@playwright/test";
import { base } from "./support/isolated";

const headers = { Origin: base };

test("an EDITOR session cannot be created and a stale EDITOR cookie is rejected without promotion", async ({
  request,
  browser,
}) => {
  const rejected = await request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "EDITOR" },
  });
  expect(rejected.status()).toBe(400);
  expect(rejected.headers()["set-cookie"]).toBeUndefined();
  expect((await request.get(`${base}/api/admin/products`)).status()).toBe(401);

  // A cookie in the former EDITOR format grants nothing: no read, no write,
  // and the administration page falls back to staff sign-in.
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: "kent-preview",
      value: `EDITOR.${Date.now() + 3_600_000}.${"0".repeat(64)}`,
      url: base,
    },
  ]);
  const api = context.request;
  expect((await api.get(`${base}/api/admin/products`)).status()).toBe(401);
  expect(
    (
      await api.post(`${base}/api/admin/products`, {
        headers,
        data: { id: "x", action: "delete" },
      })
    ).status(),
  ).toBe(403);
  expect((await api.get(`${base}/api/admin/orders`)).status()).toBe(403);
  const page = await context.newPage();
  await page.goto(`${base}/kent_admin`);
  await expect(page.locator(".product-table")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "مرحبًا بعودتك", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await context.close();
});

test("Super Admin reaches every operation; Admin has no staff management", async ({
  request,
}) => {
  const operations = ["orders", "customers", "history", "design", "staff"];
  await request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "SUPER_ADMIN" },
  });
  // Orders, customers and staff are connected sections that return their
  // data; the others are previews that report the caller's scope.
  const connected: Record<string, string> = {
    orders: "orders",
    customers: "customers",
    staff: "members",
  };
  for (const operation of operations) {
    const response = await request.get(`${base}/api/admin/${operation}`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    if (connected[operation])
      expect(Array.isArray(body[connected[operation]])).toBeTruthy();
    else expect(body.scope).toBe("full");
  }
  expect((await request.get(`${base}/api/admin/products`)).status()).toBe(200);
  await request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  // Staff management is Super Admin only.
  const superAdminOnly = ["staff"];
  for (const operation of operations) {
    const response = await request.get(`${base}/api/admin/${operation}`);
    expect(response.status()).toBe(
      superAdminOnly.includes(operation) ? 403 : 200,
    );
    if (superAdminOnly.includes(operation)) continue;
    if (connected[operation]) {
      expect(
        Array.isArray((await response.json())[connected[operation]]),
      ).toBeTruthy();
    } else {
      expect((await response.json()).scope).toBe("full");
    }
  }
  expect((await request.get(`${base}/api/admin/unknown`)).status()).toBe(403);
  // Technical integrations are no longer a dashboard section.
  expect((await request.get(`${base}/api/admin/technical`)).status()).toBe(403);
  expect((await request.get(`${base}/api/admin/products`)).status()).toBe(200);
});
