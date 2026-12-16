import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

test("staff set the Instagram and Facebook links shown across the store", async ({
  page,
  browser,
}) => {
  const endpoint = base + "/api/admin/social-links";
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
    const card = page.getByRole("region", { name: "روابط التواصل الاجتماعي" });
    const instagram = card.getByRole("textbox", { name: "رابط إنستجرام" });
    const facebook = card.getByRole("textbox", { name: "رابط فيسبوك" });
    const save = card.getByRole("button", { name: "حفظ الروابط" });
    await expect(instagram).toHaveValue(original.instagram);
    await expect(save).toBeDisabled();

    // A link to another site is refused and nothing changes.
    await instagram.fill("https://example.com/kent");
    await save.click();
    await expect(card.getByRole("alert")).toContainText("instagram.com");

    await instagram.fill("instagram.com/kent.test.store/");
    await facebook.fill("");
    await save.click();
    await expect(card.getByText("تم حفظ الروابط.")).toBeVisible();
    await expect(instagram).toHaveValue(
      "https://instagram.com/kent.test.store",
    );
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: test.info().outputPath("social-links-admin.png"),
    });

    // The store shows Instagram everywhere and hides the empty Facebook link.
    // The footer link appears on every page.
    for (const [path, least] of [
      ["/ar/contact", 1],
      ["/ar/about", 1],
    ] as const) {
      await store.goto(base + path);
      const links = store.locator(
        'a[href="https://instagram.com/kent.test.store"]',
      );
      // The page renders in the browser: wait for it before counting.
      await expect(store.locator("footer")).toBeVisible();
      expect(await links.count()).toBeGreaterThanOrEqual(least);
      await expect(store.locator('a[href*="facebook.com"]')).toHaveCount(0);
    }
    await expect(
      store.getByRole("contentinfo").getByRole("link", { name: "إنستجرام" }),
    ).toHaveAttribute("target", "_blank");
  } finally {
    await store.close();
    await page.request.put(endpoint, { headers, data: original });
  }
});
