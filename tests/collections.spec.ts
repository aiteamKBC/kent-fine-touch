import {
  test,
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { base } from "./support/isolated";
import { auditEntries, resetCollections, storedCollections } from "./support/backend";

// Collection orders live in the isolated test backend. Every collection is
// reset to its default order before and after this file.
const headers = { Origin: base };
type StoredOrders = {
  orders: Record<string, { ids: string[]; updatedBy: string }>;
};
test.beforeAll(resetCollections);
test.afterAll(resetCollections);

type AdminCollection = {
  key: string;
  items: { id: string; title: { ar: string }; status: string }[];
  saved: { updatedAt: string } | null;
};
async function signIn(request: APIRequestContext, role = "ADMIN") {
  expect(
    (
      await request.post(`${base}/api/preview-session`, {
        headers,
        data: { role },
      })
    ).ok(),
  ).toBeTruthy();
}
async function collections(
  request: APIRequestContext,
): Promise<AdminCollection[]> {
  return (await (await request.get(`${base}/api/admin/collections`)).json())
    .collections;
}
const saveOrder = (request: APIRequestContext, data: unknown) =>
  request.post(`${base}/api/admin/collections`, { headers, data });

async function openCollection(page: Page, name: string) {
  await page.goto(`${base}/kent_admin`);
  const menu = page.locator(".admin-menu");
  const sections = page.getByRole("button", { name: "إظهار أقسام المنتجات" });
  await expect(menu.or(sections).filter({ visible: true }).first()).toBeVisible();
  if (await menu.isVisible()) await menu.click();
  await sections.click();
  await page.getByRole("button", { name: "المجموعات", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.locator("li[data-id]").first()).toBeVisible();
}
async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, {
    steps: 3,
  });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
  await page.mouse.up();
}
const ids = (page: Page) =>
  page
    .locator("li[data-id]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-id")));

test("Admin reorders a collection by dragging; the storefront follows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page.request);
  await page.goto(`${base}/kent_admin?section=products`);
  // A submenu inside Products, opened with the arrow next to it.
  const nav = page.locator(".admin-sidebar nav");
  const toggle = nav.getByRole("button", { name: "إظهار أقسام المنتجات" });
  const collectionsItem = nav.getByRole("button", {
    name: "المجموعات",
    exact: true,
  });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(collectionsItem).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator("#products-submenu").getByRole("button"),
  ).toHaveText(["المجموعات"]);
  await page.screenshot({
    path: test.info().outputPath("collections-sidebar.png"),
    clip: { x: 1200, y: 140, width: 240, height: 260 },
  });
  // The arrow only opens the group; the Products item opens products.
  await expect(page.locator(".admin-title h1")).toContainText("المنتجات");
  await collectionsItem.click();
  await expect(collectionsItem).toHaveAttribute("aria-current", "page");
  await toggle.click();
  await expect(collectionsItem).toHaveCount(0);
  await toggle.click();
  for (const name of ["أطقم المكتب", "إكسسوارات المكتب", "ستاندات كريستال"])
    await expect(
      page.getByRole("button", { name: new RegExp(name) }),
    ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("collections-overview.png"),
    fullPage: true,
  });

  const before = (await collections(page.request)).find(
    (c) => c.key === "office-sets",
  )!;
  expect(before.saved).toBeNull();
  // Move the third visible (Active) product to the first position.
  const activeIds = before.items
    .filter((i) => i.status === "Active")
    .map((i) => i.id);
  const moved = activeIds[2];
  const movedTitle = before.items.find((i) => i.id === moved)!.title.ar;
  await openCollection(page, "أطقم المكتب");
  const original = await ids(page);
  // The editor lists only what customers see.
  expect(original).toEqual(activeIds);
  await expect(page.getByText(/مخفي/)).toHaveCount(0);
  const grid = await page
    .locator("ul:has(> li[data-id])")
    .evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    );
  if ((page.viewportSize()?.width ?? 0) > 1100) expect(grid).toBe(4);
  const card = (id: string) => page.locator(`li[data-id="${id}"]`);
  await drag(page, card(moved), page.locator("li[data-id]").first());
  await expect.poll(() => ids(page).then((x) => x[0])).toBe(moved);
  await expect(page.getByText("تغييرات غير محفوظة")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("collections-unsaved.png"),
  });
  // Cancel restores the saved order exactly.
  await page.getByRole("button", { name: "إلغاء التغييرات" }).click();
  expect(await ids(page)).toEqual(original);
  await expect(page.getByText("تغييرات غير محفوظة")).toHaveCount(0);

  await drag(page, card(moved), page.locator("li[data-id]").first());
  await expect.poll(() => ids(page).then((x) => x[0])).toBe(moved);
  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/admin/collections") &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "حفظ الترتيب" }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByText("تم حفظ ترتيب المجموعة")).toBeVisible();
  await expect(page.getByText("تغييرات غير محفوظة")).toHaveCount(0);
  await expect(page.getByText(/آخر حفظ/)).toBeVisible();

  // Persisted server-side by stable IDs, with an audit entry.
  const stored = await storedCollections<StoredOrders>();
  const audit = (await auditEntries("collection", "office-sets")).filter(
    (e) => e.action === "reorder",
  );
  expect(stored.orders["office-sets"].ids[0]).toBe(moved);
  // Hidden products are kept in the stored order, after the visible ones.
  expect(stored.orders["office-sets"].ids).toHaveLength(before.items.length);
  expect(stored.orders["office-sets"].ids.slice(0, original.length)).toEqual([
    moved,
    ...original.filter((id) => id !== moved),
  ]);
  expect(audit).toHaveLength(1);
  expect(audit[0]).toMatchObject({
    version: 1,
    role: "ADMIN",
    collection: "office-sets",
    action: "reorder",
    before: null,
  });
  expect((audit[0].after as string[])[0]).toBe(moved);

  // Category page opens in the saved order; price sorting still works.
  await page.goto(`${base}/ar/category/office-sets`);
  await expect(page.locator("#sort")).toHaveValue("manual");
  await expect(
    page.locator(".catalog-grid .product-card h3").first(),
  ).toHaveText(movedTitle);
  // Hidden products stay invisible: only the Active ones are listed.
  await expect(page.locator(".catalog-grid .product-card")).toHaveCount(
    activeIds.length,
  );
  if ((page.viewportSize()?.width ?? 0) > 1180)
    expect(
      await page
        .locator(".catalog-grid")
        .evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
        ),
    ).toBe(4);
  await page.locator("#sort").selectOption("low");
  const low = (await page.locator(".catalog-grid .price").allInnerTexts())
    .map((t) => Number(t.replace(/[^\d]/g, "")))
    .filter((n) => n > 0);
  expect(low).toEqual([...low].sort((x, y) => x - y));
  // Other collections keep the default until their own order is saved.
  await page.goto(`${base}/ar/category/crystal`);
  await expect(page.locator("#sort")).toHaveValue("high");
  // Homepage office-sets strip uses the saved order.
  await page.goto(`${base}/ar`);
  await expect(
    page.locator(".product-strip .product-card h3").first(),
  ).toHaveText(movedTitle);
});

test("keyboard reordering works in Arabic and English", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page.request);
  await openCollection(page, "إكسسوارات المكتب");
  const original = await ids(page);
  const first = page.locator(`li[data-id="${original[0]}"]`);
  await first.focus();
  await page.keyboard.press("Space");
  // RTL: the left arrow moves toward the end.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  expect((await ids(page))[2]).toBe(original[0]);
  // Escape returns a picked-up card to where it started.
  await first.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  expect((await ids(page))[2]).toBe(original[0]);
  await page.getByRole("button", { name: "إلغاء التغييرات" }).click();
  expect(await ids(page)).toEqual(original);

  // English: left-to-right, the right arrow moves toward the end.
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator(".admin-app")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("button", { name: "Save order" })).toBeDisabled();
  await page.locator(`li[data-id="${original[0]}"]`).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  expect((await ids(page))[1]).toBe(original[0]);
  await page.screenshot({
    path: test.info().outputPath("collections-english.png"),
  });
  await page.getByRole("button", { name: "Discard changes" }).click();
});

test("touch: a long press picks a card up and dragging moves it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await signIn(page.request);
  await openCollection(page, "ستاندات كريستال");
  const original = await ids(page);
  // Keep both cards clear of the 80 px edges where dragging auto-scrolls.
  await page
    .locator("li[data-id]")
    .first()
    .evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 120));
  const from = (await page.locator("li[data-id]").nth(2).boundingBox())!;
  const to = (await page.locator("li[data-id]").first().boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const point = (x: number, y: number) => [{ x, y, id: 1 }];
  const fx = from.x + from.width / 2;
  const fy = from.y + from.height / 2;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: point(fx, fy),
  });
  await page.waitForTimeout(450);
  const tx = to.x + to.width / 2;
  const ty = to.y + to.height / 2;
  for (let i = 1; i <= 12; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(fx + ((tx - fx) * i) / 12, fy + ((ty - fy) * i) / 12),
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect.poll(() => ids(page).then((x) => x[0])).toBe(original[2]);
  await page.screenshot({
    path: test.info().outputPath("collections-mobile.png"),
  });
  await context.close();
});

test("collection API enforces permissions, validation and concurrency", async ({
  playwright,
  request,
}) => {
  // Signed out: no reading, no writing.
  const anonymous = await playwright.request.newContext();
  expect((await anonymous.get(`${base}/api/admin/collections`)).status()).toBe(
    401,
  );
  expect(
    (
      await anonymous.post(`${base}/api/admin/collections`, {
        headers,
        data: { collection: "crystal", ids: [], expected: null },
      })
    ).status(),
  ).toBe(403);
  await anonymous.dispose();

  await signIn(request);
  const crystal = (await collections(request)).find(
    (c) => c.key === "crystal",
  )!;
  const order = crystal.items.map((i) => i.id).reverse();
  // Cross-site requests are refused.
  expect(
    (
      await request.post(`${base}/api/admin/collections`, {
        data: { collection: "crystal", ids: order, expected: null },
      })
    ).status(),
  ).toBe(403);
  for (const data of [
    { collection: "review", ids: order, expected: null },
    { collection: "crystal", ids: order, expected: null, extra: true },
    { collection: "crystal", ids: [...order, order[0]], expected: null },
    { collection: "crystal", ids: "x", expected: null },
  ])
    expect((await saveOrder(request, data)).status()).toBe(400);
  // Missing or foreign products mean the editor is out of date.
  expect(
    (
      await saveOrder(request, {
        collection: "crystal",
        ids: order.slice(1),
        expected: null,
      })
    ).status(),
  ).toBe(409);
  const accessory = (await collections(request)).find(
    (c) => c.key === "accessories",
  )!.items[0].id;
  expect(
    (
      await saveOrder(request, {
        collection: "crystal",
        ids: [...order.slice(1), accessory],
        expected: null,
      })
    ).status(),
  ).toBe(409);

  // Super Admin may save; a second save from the same starting point is stale.
  await signIn(request, "SUPER_ADMIN");
  const first = await saveOrder(request, {
    collection: "crystal",
    ids: order,
    expected: null,
  });
  expect(first.status()).toBe(200);
  expect(
    (
      await saveOrder(request, {
        collection: "crystal",
        ids: order,
        expected: null,
      })
    ).status(),
  ).toBe(409);
  const { updatedAt } = await first.json();
  expect(
    (
      await saveOrder(request, {
        collection: "crystal",
        ids: [...order].reverse(),
        expected: updatedAt,
      })
    ).status(),
  ).toBe(200);
  const crystalAudit = (await auditEntries("collection", "crystal")).filter(
    (e) => e.action === "reorder",
  );
  expect(crystalAudit).toHaveLength(2);
  expect(crystalAudit.at(-1)!.role).toBe("SUPER_ADMIN");
});

test("a product added after saving is appended to the collection", async ({
  request,
}) => {
  await signIn(request);
  // Save an order first (self-contained: does not rely on earlier tests).
  const current = (await collections(request)).find(
    (c) => c.key === "office-sets",
  )!;
  expect(
    (
      await saveOrder(request, {
        collection: "office-sets",
        ids: current.items.map((i) => i.id),
        expected: current.saved?.updatedAt ?? null,
      })
    ).status(),
  ).toBe(200);
  const created = await request.post(`${base}/api/admin/products`, {
    headers,
    data: {
      handle: "collection-order-test-set",
      title: {
        ar: "طقم اختبار ترتيب المجموعة",
        en: "Collection order test set",
      },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      images: [],
      variants: [
        {
          id: "local_collection_order_test",
          sku: "",
          price: 99999,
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
        name: true,
        text: false,
        logo: false,
        instructions: false,
        limit: 40,
        charge: 0,
        preparation: { ar: "", en: "" },
      },
    },
  });
  expect(created.status()).toBe(200);
  const { id } = await created.json();
  try {
    const sets = (await collections(request)).find(
      (c) => c.key === "office-sets",
    )!;
    // The new product follows the saved ones even though it has the highest
    // price.
    expect(sets.saved).not.toBeNull();
    expect(sets.items.at(-1)!.id).toBe(id);
    // The category page lists it (its data comes from the storefront catalog).
    const page = await (
      await request.get(`${base}/api/storefront/catalog`)
    ).text();
    const position = page.indexOf("طقم اختبار ترتيب المجموعة");
    expect(position).toBeGreaterThan(-1);
  } finally {
    await request.post(`${base}/api/admin/products`, {
      headers,
      data: { id, action: "delete" },
    });
  }
});
