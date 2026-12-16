import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { base, dataDir } from "./support/isolated";
import { storedProduct } from "./support/backend";

// Product media manager. Uploads are written to the isolated data directory
// (.test-runtime/data/uploads); products are created in the isolated fixture
// and soft-deleted afterwards. No real product data or media is touched.
const headers = { Origin: base };
const uploadsDir = path.join(dataDir, "uploads");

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
// Distinct solid-colour images; every colour gives a different file hash.
async function image(
  color: string,
  format: "png" | "jpeg" | "webp" = "png",
  size = 320,
) {
  const base = sharp({
    create: { width: size, height: size, channels: 3, background: color },
  });
  return format === "png"
    ? base.png().toBuffer()
    : format === "jpeg"
      ? base.jpeg().toBuffer()
      : base.webp().toBuffer();
}
const upload = (
  request: APIRequestContext,
  buffer: Buffer,
  name = "photo.png",
  mimeType = "image/png",
  extra: Record<string, string> = headers,
) =>
  request.post(`${base}/api/admin/media`, {
    headers: extra,
    multipart: { file: { name, mimeType, buffer } },
  });
const product = (
  handle: string,
  images: { url: string; alt: string; position: number; kind?: string }[],
  status = "Active",
) => ({
  handle,
  title: { ar: `منتج وسائط ${handle}`, en: `Media product ${handle}` },
  description: { ar: "", en: "" },
  status,
  category: "accessories",
  images,
  variants: [
    {
      id: `local_${handle}`,
      sku: "",
      price: 4321,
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
});
const save = (request: APIRequestContext, data: unknown) =>
  request.post(`${base}/api/admin/products`, { headers, data });
const remove = (request: APIRequestContext, id: string) =>
  request.post(`${base}/api/admin/products`, {
    headers,
    data: { id, action: "delete" },
  });
const fileOf = (url: string) => path.join(uploadsDir, url.split("/").pop()!);
async function card(request: APIRequestContext, id: string) {
  return (
    await (await request.get(`${base}/api/catalog/items?ids=${id}`)).json()
  ).products[0];
}

test("uploads are validated, de-duplicated, cleaned of metadata and permission-checked", async ({
  request,
  playwright,
}) => {
  const anonymous = await playwright.request.newContext();
  const png = await image("#c0392b");
  // No staff session, or a foreign origin: rejected before reading the file.
  expect((await upload(anonymous, png)).status()).toBe(403);
  await signIn(request);
  expect(
    (
      await upload(request, png, "a.png", "image/png", {
        Origin: "https://attacker.example",
      })
    ).status(),
  ).toBe(403);

  // The real content decides, not the name or declared type.
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  );
  const disguised = await upload(request, svg, "evil.png", "image/png");
  expect(disguised.status()).toBe(415);
  expect((await disguised.json()).code).toBe("type");
  const corrupt = Buffer.concat([png.subarray(0, 40), Buffer.alloc(400, 7)]);
  const broken = await upload(request, corrupt, "broken.png");
  expect(broken.status()).toBe(415);
  expect((await broken.json()).code).toBe("corrupt");
  const huge = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.alloc(10 * 1024 * 1024),
  ]);
  expect((await upload(request, huge, "big.jpg", "image/jpeg")).status()).toBe(
    413,
  );

  // Phone-style metadata is removed from the stored copy.
  const withExif = await sharp({
    create: { width: 300, height: 200, channels: 3, background: "#16a085" },
  })
    .jpeg()
    .withExif({ IFD0: { Make: "SecretCam", Artist: "Private Person" } })
    .toBuffer();
  expect(withExif.includes("SecretCam")).toBeTruthy();
  const first = await upload(request, withExif, "phone.jpg", "image/jpeg");
  expect(first.status()).toBe(201);
  const stored = await first.json();
  expect(stored.url).toMatch(/^\/uploads\/[a-f0-9]{64}\.jpg$/);
  expect(stored).toMatchObject({ width: 300, height: 200 });
  const bytes = await readFile(fileOf(stored.url));
  expect(bytes.includes("SecretCam")).toBeFalsy();
  expect(bytes.includes("Private Person")).toBeFalsy();
  // The same image again reuses the stored file.
  const again = await upload(request, withExif, "copy.jpg", "image/jpeg");
  expect(again.status()).toBe(200);
  expect(await again.json()).toMatchObject({
    url: stored.url,
    deduplicated: true,
  });

  // Not yet used by a visible product: staff only.
  expect((await anonymous.get(`${base}${stored.url}`)).status()).toBe(404);
  const staff = await request.get(`${base}${stored.url}`);
  expect(staff.status()).toBe(200);
  expect(staff.headers()["content-type"]).toBe("image/jpeg");
  expect(staff.headers()["x-content-type-options"]).toBe("nosniff");
  for (const probe of [
    "/uploads/not-a-hash.png",
    "/uploads/..%2Fimported.json",
    "/uploads/..%2F..%2Fpackage.json",
    `/uploads/${"0".repeat(64)}.png`,
  ]) {
    // The server may refuse malformed paths itself (400); nothing is ever served.
    const status = (await request.get(`${base}${probe}`)).status();
    expect([400, 404], probe).toContain(status);
  }
  await anonymous.dispose();
});

test("saving enforces stored uploads, shares files safely and keeps dimension images off the main slot", async ({
  request,
  playwright,
}) => {
  await signIn(request);
  const anonymous = await playwright.request.newContext();
  const [photo, drawing, shared, hidden] = await Promise.all(
    ["#2980b9", "#8e44ad", "#d35400", "#7f8c8d"].map(async (color) => {
      const r = await upload(request, await image(color), `${color}.png`);
      expect(r.ok()).toBeTruthy();
      return (await r.json()).url as string;
    }),
  );
  const stamp = Date.now();
  // A URL that looks like an upload but was never stored is refused.
  expect(
    (
      await save(
        request,
        product(`media-missing-${stamp}`, [
          { url: `/uploads/${"f".repeat(64)}.png`, alt: "", position: 1 },
        ]),
      )
    ).status(),
  ).toBe(400);
  expect(
    (
      await save(
        request,
        product(`media-dup-${stamp}`, [
          { url: photo, alt: "", position: 1 },
          { url: photo, alt: "", position: 2 },
        ]),
      )
    ).status(),
  ).toBe(400);

  // Dimension image listed first: the card still shows the product photo.
  const a = await save(
    request,
    product(`media-a-${stamp}`, [
      { url: drawing, alt: "مقاسات", position: 1, kind: "dimensions" },
      { url: photo, alt: "صورة", position: 2, kind: "product" },
      { url: shared, alt: "", position: 3 },
    ]),
  );
  expect(a.status()).toBe(200);
  const aId = (await a.json()).id;
  const b = await save(
    request,
    product(`media-b-${stamp}`, [{ url: shared, alt: "", position: 1 }]),
  );
  const bId = (await b.json()).id;
  const h = await save(
    request,
    product(
      `media-h-${stamp}`,
      [{ url: hidden, alt: "", position: 1 }],
      "Hidden",
    ),
  );
  const hId = (await h.json()).id;
  try {
    expect((await card(request, aId)).image.url).toBe(photo);
    // Only the staff override is stored; the default kind is implied.
    expect((await storedProduct(aId)).images).toEqual([
      { url: drawing, alt: "مقاسات", position: 1, kind: "dimensions" },
      { url: photo, alt: "صورة", position: 2 },
      { url: shared, alt: "", position: 3 },
    ]);
    // Staff see the resolved kind of every image.
    const admin = (
      await (await request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: { id: string }) => p.id === aId);
    expect(admin.images.map((i: { kind: string }) => i.kind)).toEqual([
      "dimensions",
      "product",
      "product",
    ]);

    // Visible product images are public; a Hidden product's are staff only.
    expect((await anonymous.get(`${base}${photo}`)).status()).toBe(200);
    expect((await anonymous.get(`${base}${hidden}`)).status()).toBe(404);
    expect((await request.get(`${base}${hidden}`)).status()).toBe(200);
    // The category page shows it (its data comes from the storefront catalog).
    const page = await (
      await anonymous.get(`${base}/api/storefront/catalog`)
    ).text();
    expect(page).toContain(photo);

    // Removing images from A: the shared file stays (B uses it), the
    // drawing nobody else uses is deleted from storage.
    const { previews: _previews, origin: _origin, ...stored } = admin;
    void _previews;
    void _origin;
    expect(
      (
        await save(request, {
          ...stored,
          images: [{ url: photo, alt: "صورة", position: 1, kind: "product" }],
        })
      ).status(),
    ).toBe(200);
    expect(existsSync(fileOf(shared))).toBeTruthy();
    expect(existsSync(fileOf(drawing))).toBeFalsy();
    expect((await request.get(`${base}${drawing}`)).status()).toBe(404);
    expect((await anonymous.get(`${base}${shared}`)).status()).toBe(200);
  } finally {
    for (const id of [aId, bId, hId]) await remove(request, id);
    await anonymous.dispose();
  }
  // A deleted product keeps its files for history.
  expect(existsSync(fileOf(photo))).toBeTruthy();
});

async function openEditor(page: Page, title: string) {
  await page.goto(`${base}/kent_admin?section=products`);
  await page.getByLabel("ابحث بالاسم أو الرابط أو SKU").fill(title);
  await page.getByRole("button", { name: title, exact: true }).click();
  await expect(page.locator("dialog.editor-dialog")).toBeVisible();
}
const section = (page: Page, kind: string) =>
  page.locator(`section[data-kind="${kind}"]`);
const cards = (page: Page, kind: string) =>
  section(page, kind).locator("li[data-id]");
const urls = (page: Page, kind: string) =>
  cards(page, kind).evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-id")),
  );

test("staff manage product media visually: upload, classify, reorder, replace, bulk delete, preview", async ({
  page,
}) => {
  test.setTimeout(120000);
  await signIn(page.request);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const handle = `media-ui-${Date.now()}`;
  const created = await save(page.request, product(handle, []));
  const { id } = await created.json();
  const title = `منتج وسائط ${handle}`;
  try {
    await openEditor(page, title);
    await expect(section(page, "product")).toContainText("لا توجد صور");
    const [red, green, blue, yellow, purple] = await Promise.all([
      image("#e74c3c", "png"),
      image("#27ae60", "jpeg"),
      image("#2c3e50", "webp"),
      image("#f1c40f", "png"),
      image("#9b59b6", "png"),
    ]);
    // Multiple files at once, plus one unsupported file with a clear error.
    await page.getByTestId("upload-product").setInputFiles([
      { name: "red.png", mimeType: "image/png", buffer: red },
      { name: "green.jpg", mimeType: "image/jpeg", buffer: green },
      { name: "blue.webp", mimeType: "image/webp", buffer: blue },
      { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
    ]);
    await expect(cards(page, "product")).toHaveCount(3);
    await expect(section(page, "product")).toContainText(
      "notes.txt: الصيغة غير مدعومة",
    );
    await section(page, "product")
      .getByRole("button", { name: "إغلاق" })
      .click();
    const [redUrl, greenUrl, blueUrl] = await urls(page, "product");
    expect(redUrl).toMatch(/^\/uploads\/[a-f0-9]{64}\.png$/);
    await expect(cards(page, "product").first()).toContainText(
      "الصورة الرئيسية",
    );
    await section(page, "product").scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        cards(page, "product")
          .locator("img")
          .evaluateAll((imgs) =>
            imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0),
          ),
      )
      .toBe(true);
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: test.info().outputPath("media-manager-desktop.png"),
    });

    // Move to dimension images without uploading again.
    await cards(page, "product")
      .nth(2)
      .getByRole("button", { name: "نقل إلى صور المقاسات" })
      .click();
    expect(await urls(page, "dimensions")).toEqual([blueUrl]);
    // Set as main.
    await cards(page, "product")
      .nth(1)
      .getByRole("button", { name: "تعيين كصورة رئيسية" })
      .click();
    expect(await urls(page, "product")).toEqual([greenUrl, redUrl]);
    await cards(page, "product")
      .first()
      .getByLabel("النص البديل")
      .fill("صورة أمامية للمنتج");
    // Keyboard reorder (RTL: ArrowRight moves towards the start).
    const redCard = cards(page, "product").nth(1);
    await redCard.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    expect(await urls(page, "product")).toEqual([redUrl, greenUrl]);

    // Replace keeps position and alt text.
    const chooser = page.waitForEvent("filechooser");
    await cards(page, "product")
      .nth(1)
      .getByRole("button", { name: "استبدال الصورة" })
      .click();
    await (
      await chooser
    ).setFiles({ name: "yellow.png", mimeType: "image/png", buffer: yellow });
    await expect
      .poll(async () => (await urls(page, "product"))[1])
      .not.toBe(greenUrl);
    const yellowUrl = (await urls(page, "product"))[1]!;
    await expect(
      cards(page, "product").nth(1).getByLabel("النص البديل"),
    ).toHaveValue("صورة أمامية للمنتج");

    // Bulk selection and deletion.
    await page.getByTestId("upload-dimensions").setInputFiles({
      name: "purple.png",
      mimeType: "image/png",
      buffer: purple,
    });
    await expect(cards(page, "dimensions")).toHaveCount(2);
    const purpleUrl = (await urls(page, "dimensions"))[1]!;
    await cards(page, "dimensions").nth(1).getByRole("checkbox").check();
    await expect(page.getByRole("toolbar")).toContainText("تم تحديد 1");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "حذف المحدد" }).click();
    expect(await urls(page, "dimensions")).toEqual([blueUrl]);

    // Full-screen preview, keyboard navigation, Escape closes only it.
    await cards(page, "product")
      .first()
      .getByRole("button", { name: "عرض بملء الشاشة" })
      .click();
    const viewer = page.locator("dialog[aria-label='عرض بملء الشاشة']");
    await expect(viewer).toBeVisible();
    await expect(viewer).toContainText("صور المنتج · 1 من 3");
    await page.keyboard.press("ArrowLeft");
    await expect(viewer).toContainText("2 من 3");
    await page.screenshot({
      path: test.info().outputPath("media-lightbox.png"),
    });
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(page.locator("dialog.editor-dialog")).toBeVisible();

    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.locator("dialog.editor-dialog")).toHaveCount(0);

    // Persisted: order, classification and alt text survive a reload.
    const saved = (
      await (await page.request.get(`${base}/api/admin/products`)).json()
    ).products.find((p: { id: string }) => p.id === id);
    expect(
      saved.images.map((i: { url: string; kind: string; alt: string }) => [
        i.url,
        i.kind,
        i.alt,
      ]),
    ).toEqual([
      [redUrl, "product", ""],
      [yellowUrl, "product", "صورة أمامية للمنتج"],
      [blueUrl, "dimensions", ""],
    ]);
    // Replaced and deleted uploads that nothing references were cleaned up.
    expect(existsSync(fileOf(greenUrl!))).toBeFalsy();
    expect(existsSync(fileOf(purpleUrl))).toBeFalsy();
    await page.reload();
    await openEditor(page, title);
    expect(await urls(page, "product")).toEqual([redUrl, yellowUrl]);
    expect(await urls(page, "dimensions")).toEqual([blueUrl]);

    // Storefront: the main image is the first product photo.
    expect((await card(page.request, id)).image.url).toBe(redUrl);
    const storefront = await page.context().newPage();
    await storefront.goto(`${base}/ar/product/${handle}`);
    await expect(
      storefront.locator(`img[src="${redUrl}"]`).first(),
    ).toBeVisible();
    await storefront.close();

    // Tablet and mobile layouts.
    for (const [width, height, name] of [
      [820, 1180, "media-manager-tablet.png"],
      [390, 844, "media-manager-mobile.png"],
    ] as const) {
      await page.setViewportSize({ width, height });
      await section(page, "product").scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath(name) });
    }
    // English, left to right.
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "English" }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByLabel("Search name, handle or SKU").fill(handle);
    await page
      .getByRole("button", { name: `Media product ${handle}`, exact: true })
      .click();
    await expect(section(page, "product")).toContainText("Product images");
    await expect(section(page, "dimensions")).toContainText("Dimension images");
    await section(page, "product").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: test.info().outputPath("media-manager-en.png"),
    });
  } finally {
    await remove(page.request, id);
  }
});
