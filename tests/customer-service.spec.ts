import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

test("staff can update the public customer service email and phone", async ({
  page,
  browser,
}) => {
  const endpoint = base + "/api/admin/customer-service";
  const headers = { Origin: base };
  expect((await page.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await page.request.post(base + "/api/preview-session", {
        headers,
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  const original = await (await page.request.get(endpoint)).json();
  const store = await browser.newPage();

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + "/kent_admin?section=design");
    const contact = page.getByRole("region", { name: "بيانات خدمة العملاء" });
    const phone = contact.getByRole("textbox", { name: /رقم الاتصال/ });
    const email = contact.getByRole("textbox", { name: "إيميل خدمة العملاء" });
    const save = contact.getByRole("button", {
      name: "حفظ بيانات خدمة العملاء",
    });
    const whatsapp = page.getByRole("region", { name: "واتساب" });
    const whatsappPhone = whatsapp.getByRole("textbox", {
      name: "رقم واتساب الخاص بالمتجر",
    });
    await expect(phone).toHaveValue(original.phone);
    await expect(email).toHaveValue(original.email);
    await expect(whatsappPhone).toBeVisible();
    const originalWhatsApp = await whatsappPhone.inputValue();
    await expect(save).toBeDisabled();
    await expect(
      page.getByRole("link", { name: "عرض صفحة التواصل" }),
    ).toHaveAttribute("href", "/ar/contact");

    async function expectStackedCards() {
      const contactBox = (await contact.boundingBox())!;
      const whatsappBox = (await whatsapp.boundingBox())!;
      expect(whatsappBox.y).toBeGreaterThan(contactBox.y + contactBox.height);
      expect(whatsappBox.x).toBeCloseTo(contactBox.x, 0);
      expect(whatsappBox.width).toBeCloseTo(contactBox.width, 0);
    }

    await expectStackedCards();
    await page.screenshot({
      path: test.info().outputPath("contact-settings-desktop.png"),
      fullPage: true,
    });

    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expectStackedCards();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.screenshot({
      path: test.info().outputPath("contact-settings-mobile.png"),
      fullPage: true,
    });

    await phone.fill("01210327");
    await expect(contact.getByText("تغييرات غير محفوظة")).toBeVisible();
    await save.click();
    await expect(contact.getByRole("alert")).toHaveText(
      "أدخل رقم اتصال صحيحًا.",
    );
    await phone.fill("01012345678");
    await email.fill("orders@example.com");
    await save.click();
    await expect(contact.getByRole("status")).toHaveText(
      "تم حفظ بيانات خدمة العملاء.",
    );
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(phone).toHaveValue("+201012345678");
    await expect(email).toHaveValue("orders@example.com");
    await expect(whatsappPhone).toHaveValue(originalWhatsApp);

    await store.goto(base + "/ar/contact");
    // The contact page is now a message form: the footer shows the channels.
    for (const area of [store.locator(".footer-service")]) {
      await expect(
        area.getByRole("link", { name: /01012345678/ }),
      ).toHaveAttribute("href", "tel:+201012345678");
      await expect(
        area.getByRole("link", { name: /orders@example\.com/ }),
      ).toHaveAttribute("href", "mailto:orders@example.com");
    }
    await expect(
      store
        .locator(".footer-service")
        .getByRole("link", { name: "تتبع الطلب" }),
    ).toBeVisible();
  } finally {
    await store.close();
    await page.request.put(endpoint, { headers, data: original });
  }
});
