import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { base } from "./support/isolated";

test("staff upload, replace and delete the home page video", async ({
  browser,
  page,
}) => {
  const endpoint = `${base}/api/admin/home-video`;
  expect((await page.request.get(endpoint)).status()).toBe(403);

  // A real WebM to upload: a short recording of a page.
  const recorder = await browser.newContext({
    recordVideo: {
      dir: test.info().outputPath("rec"),
      size: { width: 320, height: 240 },
    },
    viewport: { width: 320, height: 240 },
  });
  const clip = await recorder.newPage();
  await clip.setContent('<body style="margin:0;background:#a8642c"></body>');
  await clip.waitForTimeout(800);
  const path = await clip.video()!.path();
  await recorder.close();
  const video = await readFile(path);

  expect(
    (
      await page.request.post(`${base}/api/preview-session`, {
        headers: { Origin: base },
        data: { role: "ADMIN" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto(`${base}/kent_admin?section=design`);
  const panel = page.getByRole("region", { name: "فيديو الصفحة الرئيسية" });
  await expect(panel.getByText("ارفع فيديو للصفحة الرئيسية")).toBeVisible();

  // Not a video: refused.
  await panel.getByLabel("رفع فيديو").setInputFiles({
    name: "fake.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("not a video"),
  });
  await expect(panel.getByRole("alert")).toHaveText(
    "الفيديو يجب أن يكون MP4 أو WebM.",
  );

  // iPhone MOV: a clear message instead of nothing.
  await panel.getByLabel("رفع فيديو").setInputFiles({
    name: "IMG_0001.MOV",
    mimeType: "video/quicktime",
    buffer: Buffer.from("mov"),
  });
  await expect(panel.getByRole("alert")).toContainText("حوّل الفيديو إلى MP4");
  // The conversion guide opens by itself, and again from the error.
  const guide = page.getByRole("dialog", {
    name: "تحويل الفيديو إلى صيغة مناسبة",
  });
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("link", { name: "handbrake.fr" })).toHaveAttribute(
    "href",
    "https://handbrake.fr",
  );
  await guide.getByRole("button", { name: "حسنًا" }).click();
  await expect(guide).toBeHidden();
  await panel.getByRole("button", { name: "طريقة التحويل" }).click();
  await expect(guide).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();

  // H.265 (HEVC) MP4: refused by the server (many browsers cannot play it),
  // with the same guide. A minimal MP4 whose movie box names an hvc1 track.
  const box = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const hevc = Buffer.concat([
    box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2", "latin1")),
    box("mdat", Buffer.alloc(64)),
    box("moov", box("trak", box("stsd", Buffer.from("\0\0\0\0\0\0\0\x01\0\0\0\x10hvc1\0\0\0\0", "latin1")))),
  ]);
  await panel.getByLabel("رفع فيديو").setInputFiles({
    name: "render.mp4",
    mimeType: "video/mp4",
    buffer: hevc,
  });
  await expect(panel.getByRole("alert")).toContainText("H.265 (HEVC)");
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "إغلاق" }).click();
  await expect(guide).toBeHidden();
  await panel.getByLabel("عنوان فوق الفيديو (اختياري)").fill("طقم مكتب ليلك");
  await panel.getByLabel("رفع فيديو").setInputFiles({
    name: "set.webm",
    mimeType: "video/webm",
    buffer: video,
  });
  await expect(panel.locator("video")).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "استبدال الفيديو" }),
  ).toBeVisible();
  // The texts around the video: eyebrow, accented heading and sentence.
  await panel
    .getByLabel("سطر صغير فوق العنوان (اختياري)")
    .fill("من ورشتنا إلى مكتبك");
  await panel
    .getByLabel("عنوان فوق الفيديو (اختياري)")
    .fill("قطعة قطعة.. تكتمل أناقة مكتبك");
  await panel
    .getByLabel("جملة تحت العنوان (اختياري)")
    .fill("خشب طبيعي وجلد فاخر.");
  await panel.getByRole("button", { name: "حفظ النصوص" }).click();
  await expect(panel.getByRole("status")).toContainText("تم الحفظ");
  await panel.screenshot({ path: test.info().outputPath("admin-video.png") });

  const store = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await store.goto(`${base}/ar`);
    const section = store.locator("#home-video");
    await expect(
      section.getByRole("heading", { name: "قطعة قطعة.. تكتمل أناقة مكتبك" }),
    ).toBeVisible();
    await expect(section.getByText("من ورشتنا إلى مكتبك")).toBeVisible();
    await expect(section.getByText("خشب طبيعي وجلد فاخر.")).toBeVisible();
    // The words after ".." carry the accent colour.
    await expect(section.getByRole("heading").locator("span")).toHaveText(
      "تكتمل أناقة مكتبك",
    );
    const player = section.locator("video[aria-label]");
    await expect
      .poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState))
      .toBeGreaterThan(0);
    // It waits for the customer: no autoplay, still paused after loading.
    await expect(player).not.toHaveAttribute("autoplay");
    expect(await player.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    const src = (await player.getAttribute("src"))!.split("#")[0];
    const ranged = await store.request.get(`${base}${src}`, {
      headers: { Range: "bytes=0-99" },
    });
    expect(ranged.status()).toBe(206);
    expect((await ranged.body()).length).toBe(100);
    // Before playing: one play button in the middle and no browser controls
    // (they shade a paused video). Pressing it plays the video with controls.
    await expect(player).not.toHaveAttribute("controls");
    await section.scrollIntoViewIfNeeded();
    await store.screenshot({ path: test.info().outputPath("home-video.png") });
    const play = section.getByRole("button", { name: "تشغيل الفيديو" });
    const frame = (await section.locator("video[aria-label]").boundingBox())!;
    const button = (await play.boundingBox())!;
    expect(
      Math.abs(button.x + button.width / 2 - (frame.x + frame.width / 2)),
    ).toBeLessThan(2);
    await play.click();
    await expect(player).toHaveAttribute("controls");
    await expect(play).toHaveCount(0);

    // Switched off, then deleted: the section and the file go.
    await panel.getByRole("checkbox").click();
    await expect(panel.getByRole("checkbox")).not.toBeChecked();
    await store.reload();
    await expect(store.locator("#home-video")).toHaveCount(0);

    page.once("dialog", (d) => d.accept());
    await panel.getByRole("button", { name: "حذف الفيديو" }).click();
    await expect(panel.getByText("ارفع فيديو للصفحة الرئيسية")).toBeVisible();
    expect((await store.request.get(`${base}${src}`)).status()).toBe(404);
  } finally {
    await store.close();
  }
});
