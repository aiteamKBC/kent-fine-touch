import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { allProducts, saveProduct } from "@/lib/data";
import { previewRole, sameOrigin } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { productInput } from "@/lib/validation";
import type { Product } from "@/lib/model";
import sanitizeHtml from "sanitize-html";
export const dynamic = "force-dynamic";
export async function GET() {
  const role = await previewRole();
  if (!can(role, "products:read"))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 401 },
    );
  return NextResponse.json(
    { products: (await allProducts()).filter((p) => !p.deletedAt) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(request: Request) {
  const role = await previewRole();
  if (!role || !can(role, "products:write") || !sameOrigin(request))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  const raw = await request.json().catch(() => null);
  if (!raw)
    return NextResponse.json(
      { error: "Invalid request / طلب غير صالح" },
      { status: 400 },
    );
  const products = await allProducts();
  const existing = raw.id ? products.find((p) => p.id === raw.id) : null;
  if (raw.id && !existing)
    return NextResponse.json(
      { error: "Product not found / المنتج غير موجود" },
      { status: 404 },
    );
  if (raw.action === "delete" && existing) {
    await saveProduct(
      { ...existing, deletedAt: new Date().toISOString() },
      role,
    );
    return NextResponse.json({ ok: true });
  }
  const parsed = productInput.safeParse(raw);
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "Check the Arabic name, handle, prices, inventory and image URLs. / راجع الاسم العربي والرابط والأسعار والمخزون وروابط الصور.",
        fields: parsed.error.flatten(),
      },
      { status: 400 },
    );
  const value = parsed.data;
  if (products.some((p) => p.handle === value.handle && p.id !== existing?.id))
    return NextResponse.json(
      { error: "Handle already exists / رابط المنتج مستخدم بالفعل" },
      { status: 409 },
    );
  if (new Set(value.variants.map((v) => v.id)).size !== value.variants.length)
    return NextResponse.json(
      { error: "Duplicate variant IDs / معرّفات متغيرات مكررة" },
      { status: 400 },
    );
  const description = {
    ar: sanitizeHtml(value.description.ar, {
      allowedTags: sanitizeHtml.defaults.allowedTags,
      allowedAttributes: {},
    }),
    en: sanitizeHtml(value.description.en, {
      allowedTags: sanitizeHtml.defaults.allowedTags,
      allowedAttributes: {},
    }),
  };
  const p: Product = {
    ...existing,
    ...value,
    id: existing?.id || `local_${randomUUID()}`,
    type: existing?.type || value.category,
    tags: existing?.tags || [],
    translation: value.title.en && description.en ? "complete" : "missing",
    deletedAt: existing?.deletedAt || null,
    description,
  };
  await saveProduct(p, role);
  return NextResponse.json({ ok: true, id: p.id });
}
