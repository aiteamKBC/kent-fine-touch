import { NextResponse } from "next/server";
import { currentCustomer, unauthorized } from "@/lib/customer-session";
import { catalogCards } from "@/lib/data";
import { normalizeTermLookup } from "@/lib/localization/normalize";
import { available, byPrice, categoryLabels, localized } from "@/lib/model";

export const dynamic = "force-dynamic";
const pageSize = 12;

export async function GET(request: Request) {
  if (!(await currentCustomer())) return unauthorized();
  const params = new URL(request.url).searchParams;
  const category = params.get("category") || "all";
  const offset = Number(params.get("offset") ?? 0);
  if (
    (category !== "all" && !Object.hasOwn(categoryLabels, category)) ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    return NextResponse.json({ code: "invalid" }, { status: 400 });
  }

  const query = normalizeTermLookup((params.get("q") ?? "").slice(0, 100));
  const terms = query ? query.split(" ") : [];
  const matches = (await catalogCards())
    .filter((product) => {
      if (category !== "all" && product.category !== category) return false;
      if (!product.variants.some(available)) return false;
      const title = normalizeTermLookup(localized(product.title, "ar"));
      return terms.every((term) => title.includes(term));
    })
    .map((product) => ({
      ...product,
      variants: product.variants.filter(available),
    }))
    .sort(byPrice("high"));
  const products = matches.slice(offset, offset + pageSize);
  return NextResponse.json(
    {
      products,
      nextOffset:
        offset + products.length < matches.length
          ? offset + products.length
          : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
