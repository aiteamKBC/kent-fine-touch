import { NextResponse } from "next/server";
import { cardsByIds } from "@/lib/data";
export const dynamic = "force-dynamic";
// Public card DTOs for specific product IDs (cart and wishlist contents).
// Applies the same visibility rule as the catalog: Hidden or deleted products
// are simply absent from the response.
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("ids") || "";
  const ids = [...new Set(raw.split(",").filter(Boolean))];
  if (ids.length > 100 || ids.some((id) => !/^[\w-]{1,100}$/.test(id)))
    return NextResponse.json(
      { error: "Invalid product IDs / معرّفات منتجات غير صالحة" },
      { status: 400 },
    );
  return NextResponse.json(
    { products: ids.length ? await cardsByIds(ids) : [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
