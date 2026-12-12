import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import {
  adminCatalog,
  allProducts,
  BackendError,
  missingUploads,
  releaseUploads,
  saveProduct,
} from "@/lib/data";
import { storedImage } from "@/lib/media/classification";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { deleteInput, productInput, resolveStatus } from "@/lib/validation";
import type { Product } from "@/lib/model";
import sanitizeHtml from "sanitize-html";
export const dynamic = "force-dynamic";
const error = (message: string, status: number, extra?: object) =>
  NextResponse.json({ error: message, ...extra }, { status });
const descriptionForSave = (submitted: string, current?: string) =>
  submitted === current
    ? current
    : sanitizeHtml(submitted, {
        allowedTags: sanitizeHtml.defaults.allowedTags,
        allowedAttributes: {},
      });
export async function GET() {
  const role = await staffAccess();
  if (!can(role, "products:read")) return error("Unauthorized / غير مصرح", 401);
  return NextResponse.json(
    { products: await adminCatalog() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
// Backend refusals (validation, handle or variant conflicts, deleted
// products, unavailable backend) are returned with their own status.
export async function POST(request: Request) {
  try {
    return await handle(request);
  } catch (e) {
    if (e instanceof BackendError)
      return error(e.message, e.status >= 500 ? 503 : e.status, {
        fields: e.body.fields,
      });
    throw e;
  }
}
async function handle(request: Request) {
  const role = await staffAccess();
  if (!role || !can(role, "products:write") || !sameOrigin(request))
    return error("Unauthorized / غير مصرح", 403);
  const raw = await request.json().catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return error("Invalid request / طلب غير صالح", 400);
  if ("action" in raw && raw.action !== "delete")
    return error("Unknown action / إجراء غير معروف", 400);
  if (raw.id !== undefined && (typeof raw.id !== "string" || !raw.id))
    return error("Invalid product ID / معرّف منتج غير صالح", 400);
  const products = await allProducts();
  const existing = raw.id ? products.find((p) => p.id === raw.id) : undefined;
  if (raw.id && !existing)
    return error("Product not found / المنتج غير موجود", 404);
  // Soft-deleted records are retained for history only. No role may edit or
  // re-delete them until an explicit restore workflow exists.
  if (existing?.deletedAt)
    return error(
      "Product was deleted and cannot be modified / المنتج محذوف ولا يمكن تعديله",
      409,
    );
  if (raw.action === "delete") {
    const parsed = deleteInput.safeParse(raw);
    if (!parsed.success || !existing)
      return error(
        "A delete request must contain only the product ID and action. / طلب الحذف يجب أن يحتوي على معرّف المنتج والإجراء فقط.",
        400,
      );
    await saveProduct(
      { ...existing, deletedAt: new Date().toISOString() },
      role.role,
      "delete",
    );
    return NextResponse.json({ ok: true });
  }
  const parsed = productInput.safeParse(raw);
  if (!parsed.success)
    return error(
      "Check product details, prices, inventory and image URLs. / راجع بيانات المنتج والأسعار والمخزون وروابط الصور.",
      400,
      { fields: parsed.error.flatten() },
    );
  const value = parsed.data;
  if (products.some((p) => p.handle === value.handle && p.id !== existing?.id))
    return error("Handle already exists / رابط المنتج مستخدم بالفعل", 409);
  if (new Set(value.variants.map((v) => v.id)).size !== value.variants.length)
    return error("Duplicate variant IDs / معرّفات متغيرات مكررة", 400);
  // Uploaded images must exist in media storage; a URL cannot be invented.
  const urls = [
    ...value.images.map((i) => i.url),
    ...value.variants.map((v) => v.image),
  ];
  if ((await missingUploads(urls)).length)
    return error(
      "An uploaded image is missing. Upload it again. / صورة مرفوعة غير موجودة. ارفعها مرة أخرى.",
      400,
    );
  if (new Set(value.images.map((i) => i.url)).size !== value.images.length)
    return error("Duplicate images / صور مكررة", 400);
  const description = {
    ar: descriptionForSave(value.description.ar, existing?.description.ar),
    en: descriptionForSave(value.description.en, existing?.description.en),
  };
  // Variant IDs identify cart lines, so they are unique across products. A
  // new product copied from another one gets fresh IDs where they collide.
  const taken = new Set(
    products
      .filter((x) => x.id !== existing?.id)
      .flatMap((x) => x.variants.map((v) => v.id)),
  );
  if (!existing)
    value.variants = value.variants.map((v) =>
      taken.has(v.id) ? { ...v, id: `local_${randomUUID()}` } : v,
    );
  const p: Product = {
    ...existing,
    ...value,
    status: resolveStatus(value.status, existing),
    id: existing?.id || `local_${randomUUID()}`,
    type: existing?.type || value.category,
    tags: existing?.tags || [],
    translation:
      existing &&
      existing.title.en === value.title.en &&
      existing.description.en === value.description.en
        ? existing.translation
        : value.title.en && description.en
          ? "complete"
          : "missing",
    deletedAt: null,
    description,
    officeSetCopy: value.officeSetCopy,
    // kind is stored only when staff overrode the reviewed classification.
    images: value.images.map((i) => storedImage(i)),
  };
  await saveProduct(p, role.role, existing ? "update" : "create");
  // Uploads this save stopped using, plus uploads the editor added and then
  // dropped before saving. Each is deleted only if no product references it.
  const kept = new Set(urls);
  const discarded = Array.isArray(raw.discardedUploads)
    ? raw.discardedUploads
        .slice(0, 200)
        .filter((u: unknown): u is string => typeof u === "string")
    : [];
  await releaseUploads(
    [
      ...(existing?.images.map((i) => i.url) ?? []),
      ...(existing?.variants.map((v) => v.image) ?? []),
      ...discarded,
    ].filter((url) => !kept.has(url)),
  );
  return NextResponse.json({ ok: true, id: p.id });
}
