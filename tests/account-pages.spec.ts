import {
  test,
  expect,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import type { CardProduct, PublicProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";

// API fields used here; keep tooling tests independent of client TSX modules.
type Address = {
  id: number;
  name: string;
  line1: string;
  isDefault: boolean;
};
type Order = { number: number; version: string };

// These accounts, addresses and orders belong only to the isolated test backend.
const headers = { Origin: base };
const fullName = "أحمد محمد";
const firstLine = "١٢ شارع النيل";
const secondLine = "٢٤ شارع التحرير";

async function savedAddresses(page: Page) {
  const response = await page.request.get(`${base}/api/account/addresses`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { addresses: Address[] }).addresses;
}

async function createAccountWithAddresses(page: Page) {
  const registration = await page.request.post(`${base}/api/account/register`, {
    headers,
    data: {
      firstName: "أحمد",
      lastName: "محمد",
      email: `qa-account-pages-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      password: "Kent-Account-Pages-2026!",
    },
  });
  expect(registration.status()).toBe(201);
  for (const line1 of [firstLine, secondLine]) {
    const created = await page.request.post(`${base}/api/account/addresses`, {
      headers,
      data: {
        name: fullName,
        phone: "01012345678",
        line1,
        line2: "",
        city: "المعادي",
        governorate: "القاهرة",
      },
    });
    expect(created.status()).toBe(200);
  }
  const addresses = await savedAddresses(page);
  expect(addresses).toHaveLength(2);
  await page.goto(`${base}/ar/account/addresses`);
  await expect(
    page.getByRole("heading", { name: "العناوين المحفوظة", exact: true }),
  ).toBeVisible();
  return addresses;
}

function addressCard(page: Page, line1: string) {
  return page.locator("main li").filter({
    has: page.getByText(line1, { exact: true }),
  });
}

function accountNavigation(page: Page) {
  return page.getByRole("navigation", { name: "حسابي", exact: true });
}

async function pendingAddressAction(
  page: Page,
  action: Locator,
  url: string,
  method: "PUT" | "DELETE",
) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  const handler = async (route: Route) => {
    if (route.request().method() === method) {
      requests += 1;
      await gate;
    }
    await route.continue();
  };
  await page.route(url, handler);
  try {
    await action.click();
    await expect.poll(() => requests).toBe(1);
    await expect(page.locator("main ul[aria-busy]")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    const controls = page.locator("main ul[aria-busy] button");
    for (const button of await controls.all())
      await expect(button).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "إضافة عنوان", exact: true }),
    ).toBeDisabled();
    // A repeated activation while the server is pending cannot submit again.
    await action.evaluate((button: HTMLButtonElement) => button.click());
    expect(requests).toBe(1);
    const response = page.waitForResponse(
      (result) => result.url() === url && result.request().method() === method,
    );
    release();
    expect((await response).status()).toBe(200);
    await expect(page.locator("main ul[aria-busy]")).toHaveAttribute(
      "aria-busy",
      "false",
    );
  } finally {
    release();
    await page.unroute(url, handler);
  }
}

test("address failures preserve saved data and pending operations prevent duplicate actions", async ({
  page,
}) => {
  test.setTimeout(120000);
  const original = await createAccountWithAddresses(page);
  const second = original.find((address) => address.line1 === secondLine)!;
  const url = `${base}/api/account/addresses/${second.id}`;
  const card = addressCard(page, secondLine);
  const makeDefault = card.getByRole("button", {
    name: "اجعله الافتراضي",
    exact: true,
  });
  const remove = card.getByRole("button", { name: `حذف: ${secondLine}` });

  // Both failure types must be visible for both operations, without optimistic
  // deletion or changing the current default before the backend accepts it.
  for (const failure of ["server", "network"] as const) {
    for (const method of ["PUT", "DELETE"] as const) {
      const handler = async (route: Route) => {
        if (route.request().method() !== method) return route.continue();
        if (failure === "network") await route.abort("failed");
        else await route.fulfill({ status: 500, json: {} });
      };
      await page.route(url, handler);
      try {
        const completed =
          failure === "network"
            ? page.waitForEvent("requestfailed", {
                predicate: (request) =>
                  request.url() === url && request.method() === method,
              })
            : page.waitForResponse(
                (response) =>
                  response.url() === url &&
                  response.request().method() === method,
              );
        const action = method === "PUT" ? makeDefault : remove;
        await action.click();
        await completed;
        await expect(page.locator("main").getByRole("alert")).toHaveText(
          "تعذر إتمام العملية. حاول مرة أخرى.",
        );
        await expect(action).toBeEnabled();
        await expect(action).toBeFocused();
        await expect(card).toBeVisible();
        await expect(
          addressCard(page, firstLine).getByText("العنوان الافتراضي", {
            exact: true,
          }),
        ).toBeVisible();
        expect(await savedAddresses(page)).toEqual(original);
      } finally {
        await page.unroute(url, handler);
      }
    }
  }

  await pendingAddressAction(page, makeDefault, url, "PUT");
  await expect(
    page.getByRole("status").filter({ hasText: "تم تعيين العنوان الافتراضي" }),
  ).toBeVisible();
  await expect(
    card.getByText("العنوان الافتراضي", { exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "تعديل", exact: true }),
  ).toBeFocused();
  expect(
    (await savedAddresses(page)).find((address) => address.isDefault)?.id,
  ).toBe(second.id);

  await page.reload();
  await expect(
    card.getByText("العنوان الافتراضي", { exact: true }),
  ).toBeVisible();
  await pendingAddressAction(page, remove, url, "DELETE");
  await expect(
    page.getByRole("status").filter({ hasText: "تم حذف العنوان" }),
  ).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(
    addressCard(page, firstLine).getByRole("button", {
      name: "تعديل",
      exact: true,
    }),
  ).toBeFocused();
  const remaining = await savedAddresses(page);
  expect(remaining).toHaveLength(1);
  expect(remaining[0]).toMatchObject({ line1: firstLine, isDefault: true });
  await page.reload();
  await expect(addressCard(page, secondLine)).toHaveCount(0);
  await expect(addressCard(page, firstLine)).toBeVisible();
});

test("address forms move keyboard focus on opening, cancellation and successful editing", async ({
  page,
}) => {
  const addresses = await createAccountWithAddresses(page);
  const add = page.getByRole("button", { name: "إضافة عنوان", exact: true });
  await add.focus();
  await page.keyboard.press("Enter");
  const newForm = page.getByRole("form", { name: "عنوان جديد", exact: true });
  await expect(
    newForm.getByLabel("اسم المستلم", { exact: true }),
  ).toBeFocused();
  await newForm
    .getByLabel("العنوان (الشارع ورقم المبنى)")
    .fill("عنوان غير محفوظ");
  await newForm.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(newForm).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(await savedAddresses(page)).toEqual(addresses);

  const card = addressCard(page, firstLine);
  const edit = card.getByRole("button", { name: "تعديل", exact: true });
  await edit.focus();
  await page.keyboard.press("Enter");
  const editForm = page.getByRole("form", { name: `تعديل: ${firstLine}` });
  const recipient = editForm.getByLabel("اسم المستلم", { exact: true });
  await expect(recipient).toBeFocused();
  await recipient.fill("اسم غير محفوظ");
  await editForm.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(edit).toBeFocused();
  await expect(card.getByText(fullName, { exact: true })).toBeVisible();

  await edit.click();
  await expect(recipient).toBeFocused();
  await expect(recipient).toHaveValue(fullName);
  await recipient.fill("أحمد محمد علي");
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/account/addresses/") &&
        response.request().method() === "PUT",
    ),
    editForm
      .getByRole("button", { name: "حفظ التغييرات", exact: true })
      .click(),
  ]);
  expect(saved.status()).toBe(200);
  await expect(
    page.getByRole("status").filter({ hasText: "تم تحديث العنوان" }),
  ).toBeVisible();
  await expect(edit).toBeFocused();
  expect(
    (await savedAddresses(page)).find((address) => address.line1 === firstLine)
      ?.name,
  ).toBe("أحمد محمد علي");
});

async function placePhotographedOrder(page: Page, address: Address) {
  // Use an actual available fixture product and its existing downloaded photo.
  // Checkout remains real; only the disposable test database records this order.
  const catalog = await page.request.get(`${base}/api/catalog`);
  expect(catalog.status()).toBe(200);
  const products = ((await catalog.json()) as { products: PublicProduct[] })
    .products;
  const product = products.find(
    (candidate) =>
      candidate.images
        .find((image) => image.kind !== "dimensions")
        ?.url.startsWith("/media/") &&
      candidate.variants.some(
        (variant) =>
          !variant.incomplete && variant.price > 0 && variant.inventory > 0,
      ),
  );
  expect(
    product,
    "The isolated catalog should include an in-stock photographed product",
  ).toBeDefined();
  const variant = product!.variants.find(
    (item) => !item.incomplete && item.price > 0 && item.inventory > 0,
  )!;
  const cardResponse = await page.request.get(
    `${base}/api/catalog/items?ids=${product!.id}`,
  );
  expect(cardResponse.status()).toBe(200);
  const [card] = ((await cardResponse.json()) as { products: CardProduct[] })
    .products;
  expect(card.image?.url).toBeTruthy();
  const response = await page.request.post(`${base}/api/checkout`, {
    headers,
    data: {
      items: [{ variantId: variant.id, quantity: 1 }],
      paymentMethod: "cod",
      address: { addressId: address.id },
    },
  });
  expect(response.status()).toBe(201);
  return {
    order: ((await response.json()) as { order: Order }).order,
    image: card.image!.url,
  };
}

test("account pages share identity and navigation with usable mobile addresses and uncropped order photos", async ({
  page,
}, testInfo) => {
  test.setTimeout(150000);
  const addresses = await createAccountWithAddresses(page);
  const { order, image } = await placePhotographedOrder(page, addresses[0]);
  try {
    for (const viewport of [
      { name: "desktop", width: 1440, height: 1024 },
      { name: "mobile", width: 375, height: 667 },
    ]) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      let navigationWidth: number | undefined;
      for (const [tab, title] of [
        ["profile", "الملف الشخصي"],
        ["addresses", "العناوين المحفوظة"],
        ["orders", "طلباتي"],
      ] as const) {
        await page.goto(`${base}/ar/account/${tab}`);
        await expect(
          page.getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        const navigation = accountNavigation(page);
        await expect(
          navigation.getByText(fullName, { exact: true }),
        ).toBeVisible();
        await expect(
          navigation.getByText("حسابك الشخصي", { exact: true }),
        ).toBeVisible();
        await expect(
          navigation.getByRole("link", { name: title, exact: true }),
        ).toHaveAttribute("aria-current", "page");
        for (const label of ["الملف الشخصي", "العناوين المحفوظة", "طلباتي"]) {
          await expect(
            navigation.getByRole("link", { name: label, exact: true }),
          ).toBeVisible();
        }
        const bounds = await navigation.boundingBox();
        expect(bounds).not.toBeNull();
        navigationWidth ??= bounds!.width;
        expect(Math.abs(bounds!.width - navigationWidth)).toBeLessThanOrEqual(
          1,
        );

        if (tab === "addresses") {
          for (const button of await page
            .locator("main ul[aria-busy] button")
            .all()) {
            const hitArea = await button.boundingBox();
            expect(hitArea).not.toBeNull();
            expect(hitArea!.height).toBeGreaterThanOrEqual(44);
            expect(hitArea!.width).toBeGreaterThanOrEqual(44);
          }
        }
        if (tab === "orders") {
          const summary = page
            .locator("main summary")
            .filter({ hasText: `طلب #${order.number}` });
          const photo = summary.locator("img");
          await expect(photo).toHaveAttribute("src", image);
          await expect
            .poll(() =>
              photo.evaluate(
                (element: HTMLImageElement) => element.naturalWidth,
              ),
            )
            .toBeGreaterThan(0);
          await expect(photo).toHaveCSS("object-fit", "contain");
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBeTruthy();
        if (tab !== "profile") {
          await page.evaluate(async () => {
            await document.fonts.ready;
            window.scrollTo(0, 0);
          });
          await page.screenshot({
            path: testInfo.outputPath(`account-${tab}-${viewport.name}-ar.png`),
            fullPage: false,
          });
          if (viewport.name === "mobile") {
            await page.locator("main").screenshot({
              path: testInfo.outputPath(`account-${tab}-mobile-content-ar.png`),
            });
          }
        }
      }
    }
  } finally {
    // Restore fixture stock through the real customer cancellation workflow.
    const cancelled = await page.request.post(
      `${base}/api/account/orders/${order.number}`,
      {
        headers,
        data: { action: "cancel", version: order.version },
      },
    );
    expect(cancelled.status()).toBe(200);
  }
});

test("login and register keep nothing typed in the other", async ({ page }) => {
  await page.goto(`${base}/ar/login`);
  await page.locator('input[name="email"]').fill("nobody-here@example.com");
  await page.locator('input[name="password"]').fill("Wrong-Password-2026!");
  await page.locator('input[name="password"]').press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  // The in-app link to the register page: the same form component, new state.
  await page.locator('a[href="/ar/register"]').first().click();
  await expect(page).toHaveURL(/\/ar\/register$/);
  await expect(page.locator('input[name="firstName"]')).toBeVisible();
  await expect(alert).toHaveCount(0);
});
