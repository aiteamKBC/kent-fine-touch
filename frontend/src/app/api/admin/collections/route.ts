import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CollectionConflict,
  adminCollections,
  allProducts,
  saveCollectionOrder,
} from "@/lib/data";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { collectionKeys } from "@/lib/collections";
export const dynamic = "force-dynamic";

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

const orderInput = z
  .object({
    collection: z.enum(collectionKeys),
    ids: z.array(z.string().min(1).max(300)).max(5000),
    // updatedAt of the order the editor started from; null if none was saved.
    expected: z.string().max(100).nullable(),
  })
  .strict();

export async function GET() {
  const role = await staffAccess();
  if (!can(role, "products:read")) return error("Unauthorized / غير مصرح", 401);
  return NextResponse.json(
    { collections: await adminCollections() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const role = await staffAccess();
  if (!role || !can(role, "products:write") || !sameOrigin(request))
    return error("Unauthorized / غير مصرح", 403);
  const parsed = orderInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Invalid request / طلب غير صالح", 400);
  const { collection, ids, expected } = parsed.data;
  if (new Set(ids).size !== ids.length)
    return error("Duplicate product IDs / معرّفات منتجات مكررة", 400);
  // The order must list exactly the collection's current products (Hidden
  // included, deleted excluded). Anything else means the editor is out of date.
  const members = new Set(
    (await allProducts())
      .filter((p) => !p.deletedAt && p.category === collection)
      .map((p) => p.id),
  );
  if (ids.length !== members.size || ids.some((id) => !members.has(id)))
    return error(
      "The collection's products changed. Reload and try again. / تغيّرت منتجات المجموعة. أعد التحميل وحاول مرة أخرى.",
      409,
    );
  try {
    const updatedAt = await saveCollectionOrder(
      collection,
      ids,
      role.role,
      expected,
    );
    return NextResponse.json({ ok: true, updatedAt });
  } catch (e) {
    if (e instanceof CollectionConflict)
      return error(
        "Someone saved this collection meanwhile. Reload and try again. / حفظ شخص آخر هذه المجموعة. أعد التحميل وحاول مرة أخرى.",
        409,
      );
    throw e;
  }
}
