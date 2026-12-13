import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

test("staff configure WhatsApp and storefront pages share the floating link", async ({
  browser,
  page,
}) => {
  const endpoint = `${base}/api/admin/whatsapp`;
  const headers = { Origin: base };
  expect((await page.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await page.request.post(`${base}/api/preview-session`, {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await page.request.put(endpoint, {
        headers: { Origin: "https://elsewhere.example" },
        data: {},
      })
    ).status(),
  ).toBe(403);

  const store = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await page.goto(`${base}/kent_admin?section=design`);
    const panel = page.getByRole("region", { name: "واتساب" });
    const phone = panel.getByRole("textbox", {
      name: "رقم واتساب الخاص بالمتجر",
    });
    const enabled = panel.getByRole("checkbox");
    const save = panel.getByRole("button", { name: "حفظ التغييرات" });
    const saved = panel
      .getByRole("status")
      .filter({ hasText: "تم حفظ إعدادات واتساب." });
    const widget = store.getByRole("link", {
      name: "تواصل معنا عبر واتساب",
      exact: true,
    });
    const footer = store.locator(".site-footer");

    async function approachFooter() {
      await footer.evaluate((element) =>
        window.scrollBy({
          top: element.getBoundingClientRect().top - window.innerHeight * 0.65,
          behavior: "instant",
        }),
      );
      await expect(widget).toBeInViewport();
      const footerTop = (await footer.boundingBox())!.y;
      const button = (await widget.boundingBox())!;
      expect(footerTop).toBeLessThan(store.viewportSize()!.height);
      expect(footerTop - (button.y + button.height)).toBeGreaterThanOrEqual(12);
      return button.y;
    }

    await expect(phone).toHaveValue("201276478888");
    await phone.fill("1234");
    await save.click();
    await expect(panel.getByRole("alert")).toContainText(
      "أدخل رقمًا دوليًا صالحًا",
    );

    await phone.fill("+20 10 1234 5678");
    await panel
      .getByLabel("رسالة البداية بالعربية (اختياري)")
      .fill("مرحبًا & أهلًا");
    await panel
      .getByLabel("رسالة البداية بالإنجليزية (اختياري)")
      .fill("Hello & welcome");
    await enabled.check();
    await save.click();
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(phone).toHaveValue("201012345678");
    await expect(
      panel.getByLabel("رسالة البداية بالإنجليزية (اختياري)"),
    ).toHaveValue("Hello & welcome");

    await store.goto(`${base}/ar/products`);
    const href = `https://wa.me/201012345678?text=${encodeURIComponent("مرحبًا & أهلًا")}`;
    await expect(widget).toHaveAttribute("href", href);
    await expect(widget).toHaveAttribute("target", "_blank");
    await expect(widget.locator("img")).toHaveAttribute(
      "src",
      "/brand/whatsapp-glyph.svg",
    );
    const position = await widget.boundingBox();
    expect(position).toMatchObject({ x: 32, y: 900 - 36 - 52 });
    await store.evaluate(() =>
      window.scrollTo({ top: 240, behavior: "instant" }),
    );
    await expect
      .poll(() => store.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    expect(await widget.boundingBox()).toEqual(position);
    expect(await approachFooter()).toBeLessThan(position!.y);
    await expect(
      store.getByRole("link", { name: "واتساب", exact: true }),
    ).toHaveAttribute("href", href);

    await store
      .getByRole("button", { name: "أضف إلى السلة", exact: true })
      .first()
      .click();
    const cartToast = store
      .getByRole("status")
      .filter({ hasText: "تمت الإضافة" });
    await expect(cartToast).toBeVisible();
    const toastPosition = await cartToast.boundingBox();
    expect(toastPosition!.y + toastPosition!.height).toBeLessThan(
      (await widget.boundingBox())!.y,
    );

    await store.setViewportSize({ width: 390, height: 844 });
    await store.goto(`${base}/ar/products`);
    await expect(widget).toBeInViewport();
    const mobilePosition = await widget.boundingBox();
    expect(mobilePosition).toMatchObject({ x: 24, y: 844 - 28 - 46 });
    await store.locator(".storefront").evaluate((element) => {
      element.setAttribute("dir", "ltr");
    });
    expect(await widget.boundingBox()).toEqual(mobilePosition);
    expect(await approachFooter()).toBeLessThan(mobilePosition!.y);
    await store.goto(`${base}/ar/about`);
    await expect(widget).toHaveAttribute("href", href);

    await enabled.uncheck();
    await save.click();
    await expect(saved).toBeVisible();
    await store.reload();
    await expect(widget).toHaveCount(0);
    await expect(
      store.getByRole("link", { name: "واتساب", exact: true }),
    ).toBeVisible();

    await enabled.check();
    await phone.fill("");
    await save.click();
    await expect(saved).toBeVisible();
    await store.reload();
    await expect(widget).toHaveCount(0);
    await expect(
      store.getByRole("link", { name: "واتساب", exact: true }),
    ).toHaveCount(0);
  } finally {
    await page.request.put(endpoint, {
      headers,
      data: {
        enabled: true,
        phone: "201276478888",
        messageAr: "",
        messageEn: "",
      },
    });
    await store.close();
  }
});
