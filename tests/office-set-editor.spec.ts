import { expect, test } from "@playwright/test";
import { officeDescription } from "../frontend/src/lib/office-sets/presentation";
import type { AdminProduct } from "../frontend/src/lib/model";
import { base } from "./support/isolated";

test("office set editor publishes Arabic copy and piece edits while retaining source descriptions", async ({
  page,
}) => {
  test.setTimeout(90000);
  const headers = { Origin: base };
  const productsUrl = `${base}/api/admin/products`;
  const adminUrl = `${base}/kent_admin?section=products`;
  await page.setViewportSize({ width: 1170, height: 850 });
  const session = await page.request.post(`${base}/api/preview-session`, {
    headers,
    data: { role: "ADMIN" },
  });
  expect(session.ok()).toBeTruthy();

  const catalog = async (): Promise<AdminProduct[]> => {
    const response = await page.request.get(productsUrl);
    expect(response.ok()).toBeTruthy();
    return (await response.json()).products;
  };
  const source = (await catalog()).find(
    (p) =>
      p.status === "Active" &&
      p.officeSetFields?.descriptionAr === officeDescription.ar &&
      p.officeSetFields.contentsAr.length > 2,
  )!;
  const editor = page.getByRole("dialog");
  const description = editor.getByRole("textbox", {
    name: "الوصف الظاهر للعميل",
  });
  const piece = (index: number) =>
    editor.getByRole("textbox", { name: `اسم القطعة ${index}`, exact: true });
  const openEditor = async (name: string) => {
    await page.goto(adminUrl, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("textbox", { name: "ابحث بالاسم أو الرابط أو SKU" })
      .fill(name);
    await page
      .getByRole("button", { name: `تعديل: ${name}`, exact: true })
      .click();
  };
  await openEditor(source.title.ar);
  await expect(description).toHaveValue(officeDescription.ar);
  await expect(piece(1)).toHaveValue(source.officeSetFields!.contentsAr[0]);
  await expect(
    editor.getByRole("textbox", { name: /بالإنجليزية/ }),
  ).toHaveCount(0);

  const handle = `office-editor-qa-${Date.now()}`;
  const title = {
    ar: "طقم للتحقق من محرر المحتوى",
    en: "Office content verification",
  };
  const historical = {
    ar: "<p>الوصف العربي المستورد</p>",
    en: "<p>Historical English copy</p>",
  };
  const variants = source.variants.map((variant, index) => ({
    ...variant,
    id: `${handle}-${index}`,
    image: "",
  }));
  const created = await page.request.post(productsUrl, {
    headers,
    data: {
      ...source,
      id: undefined,
      handle,
      title,
      description: historical,
      images: [],
      variants,
      officeSetCopy: { contentsAr: ["حامل قديم", "قطعة للتعديل"] },
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  const newDescription = "وصف عربي من شاشة تعديل الطقم.";
  const save = async () => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === productsUrl && r.request().method() === "POST",
      ),
      editor.getByRole("button", { name: "حفظ التغييرات" }).click(),
    ]);
    expect(response.ok()).toBeTruthy();
    await expect(editor).not.toBeVisible({ timeout: 15000 });
  };
  try {
    await openEditor(title.ar);
    await description.fill(newDescription);
    await piece(2).fill("حامل أقلام");
    await editor.getByRole("button", { name: "إضافة قطعة" }).click();
    await piece(3).fill("منظم أوراق");
    await editor
      .getByRole("button", { name: "حذف القطعة 1", exact: true })
      .click();
    await save();

    const stored = (await catalog()).find((p) => p.id === id)!;
    expect(stored.title).toEqual(title);
    expect(stored.description).toEqual(historical);
    expect(stored.variants).toEqual(variants);
    expect(stored.officeSetFields).toEqual({
      descriptionAr: newDescription,
      contentsAr: ["حامل أقلام", "منظم أوراق"],
    });

    await page.goto(`${base}/ar/product/${handle}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("#office-panel-description")).toHaveText(
      newDescription,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      `${title.ar}: ${newDescription}`,
    );
    await page.getByRole("tab", { name: "محتويات الطقم" }).click();
    await expect(page.locator("#office-panel-contents li")).toHaveText([
      "حامل أقلام",
      "منظم أوراق",
    ]);
    await page.goto(`${base}/en/product/${handle}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(`${base}/ar/product/${handle}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title.ar);
    await expect(page.locator("#office-panel-description")).toHaveText(
      newDescription,
    );

    await openEditor(title.ar);
    await expect(description).toHaveValue(newDescription);
    await expect(piece(1)).toHaveValue("حامل أقلام");
    await description.fill("");
    await editor
      .getByRole("button", { name: "حذف القطعة 2", exact: true })
      .click();
    await editor
      .getByRole("button", { name: "حذف القطعة 1", exact: true })
      .click();
    await save();
    expect((await catalog()).find((p) => p.id === id)!.officeSetFields).toEqual(
      {
        descriptionAr: "",
        contentsAr: [],
      },
    );
    await page.goto(`${base}/ar/product/${handle}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("#office-panel-description")).not.toContainText(
      newDescription,
    );
    await expect(page.locator("#office-panel-contents li")).toHaveCount(0);
  } finally {
    await page.request.post(productsUrl, {
      headers,
      data: { id, action: "delete" },
    });
  }
});
