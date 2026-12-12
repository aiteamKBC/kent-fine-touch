import { NextResponse } from "next/server";
import { currentCustomer, unauthorized } from "@/lib/customer-session";
import { publicProductByHandle } from "@/lib/data";
import { productLabel } from "@/lib/localization/labels";
import { officeDetails } from "@/lib/localization/office-details";
import { available, cardProduct, localized } from "@/lib/model";
import {
  officeContents,
  officeGallery,
  officePublicCopy,
  officeWoodConfirmed,
} from "@/lib/office-sets/server";
import { detailCopy, detailGallery } from "@/lib/product-detail/server";
import type { OrderProductPreview } from "@/lib/product-detail/types";
import { plainSeoText } from "@/lib/seo/text";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await currentCustomer())) return unauthorized();
  const handle = new URL(request.url).searchParams.get("handle")?.trim();
  const product = handle ? await publicProductByHandle(handle) : null;
  if (!product)
    return NextResponse.json({ code: "not_found" }, { status: 404 });

  const locale = "ar";
  const office = product.category === "office-sets";
  const copy = office ? officePublicCopy(product) : null;
  const t = officeDetails[locale];
  const preview: OrderProductPreview = {
    title: localized(copy?.title ?? product.title, locale),
    gallery: office ? officeGallery(product) : detailGallery(product),
    description: copy
      ? localized(copy.description, locale) || t.descriptionPending
      : "",
    contents: office
      ? officeContents(product).map((item) => localized(item, locale))
      : null,
    specifications:
      office && officeWoodConfirmed(product)
        ? [{ label: t.material, value: t.wood }]
        : [],
    variants: cardProduct(product).variants.filter(available),
  };
  if (product.category === "crystal" || product.category === "accessories") {
    const details = detailCopy(product, locale);
    preview.description = details.description;
    preview.specifications = details.specifications;
  }
  if (product.category === "review") {
    preview.description = plainSeoText(
      localized(product.description, locale),
      Number.POSITIVE_INFINITY,
    );
    preview.specifications = Object.entries(product.attributes).map(
      ([label, value]) => ({ label: productLabel(label, locale), value }),
    );
  }
  return NextResponse.json(preview, {
    headers: { "Cache-Control": "no-store" },
  });
}
