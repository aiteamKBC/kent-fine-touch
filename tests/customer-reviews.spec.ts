import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

test("staff upload a customer review and the home page shows it", async ({
  browser,
  page,
}) => {
  const endpoint = `${base}/api/admin/reviews`;
  expect((await page.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await page.request.post(`${base}/api/preview-session`, {
        headers: { Origin: base },
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();

  // A real PNG to upload: a screenshot of a small page.
  await page.setViewportSize({ width: 360, height: 480 });
  await page.setContent(
    '<body style="margin:0;background:#dcf8c6;font:24px sans-serif;padding:20px">الطقم وصل وممتاز، شكرًا</body>',
  );
  const screenshot = await page.screenshot();
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${base}/kent_admin?section=design`);
  const panel = page.getByRole("region", { name: "آراء العملاء" });
  await expect(panel.getByText("لا توجد آراء بعد")).toBeVisible();
  await panel.getByLabel("رفع صورة رأي").setInputFiles({
    name: "review.png",
    mimeType: "image/png",
    buffer: screenshot,
  });
  const dialog = page.getByRole("dialog", { name: "رأي جديد" });
  await dialog.getByLabel("اسم العميل (اختياري)").fill("أ. محمد");
  await dialog.getByLabel("المنتج (اختياري)").fill("طقم مكتب ليلك");
  await dialog.getByRole("button", { name: "إضافة الرأي" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText("أ. محمد")).toBeVisible();
  await expect(panel.getByText("ظاهر")).toBeVisible();
  await expect
    .poll(() =>
      panel
        .locator("img")
        .first()
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await panel.screenshot({ path: test.info().outputPath("admin-reviews.png") });

  const store = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await store.goto(`${base}/ar`);
    const section = store.getByRole("region", { name: "آراء عملائنا" });
    await expect(section).toBeVisible();
    await section.scrollIntoViewIfNeeded();
    await store.screenshot({
      path: test.info().outputPath("home-reviews.png"),
    });
    const card = section.getByRole("button", { name: /تكبير رأي: أ\. محمد/ });
    await card.click();
    const viewer = store.getByRole("dialog");
    await expect(viewer.getByText("طقم مكتب ليلك")).toBeVisible();
    await store.screenshot({
      path: test.info().outputPath("review-viewer.png"),
    });
    const size = await viewer
      .locator("img")
      .evaluate((img: HTMLImageElement) => img.naturalWidth);
    expect(size).toBeGreaterThan(0);
    await store.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await store.setViewportSize({ width: 390, height: 844 });
    await section.scrollIntoViewIfNeeded();
    await store.screenshot({
      path: test.info().outputPath("home-reviews-mobile.png"),
    });
    expect(
      await store.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);

    // Hidden reviews leave the storefront; with none left the section goes.
    await panel.getByRole("button", { name: "إخفاء" }).click();
    await expect(panel.getByText("مخفي")).toBeVisible();
    await store.reload();
    await expect(
      store.getByRole("region", { name: "آراء عملائنا" }),
    ).toHaveCount(0);

    page.once("dialog", (d) => d.accept());
    await panel.getByRole("button", { name: /^حذف/ }).click();
    await expect(panel.getByText("لا توجد آراء بعد")).toBeVisible();
  } finally {
    await store.close();
  }
});
