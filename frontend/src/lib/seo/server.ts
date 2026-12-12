import "server-only";
import { cache } from "react";
import { publicCatalog, publicProductByHandle } from "../data";
import type { PublicProduct } from "../model";
import type { SeoProduct } from "./contracts";
import { createSeoHandlers } from "./handlers";
import { runtimeSeoConfig } from "./runtime-policy";
import { officeGallery, officePublicCopy } from "../office-sets/server";
import { detailCopy, detailGallery } from "../product-detail/server";

/** Called only AFTER the public loader has excluded Hidden/deleted records.
 * Do not promote disputed source attributes to structured specifications.
 * Original descriptions remain unchanged; review proposals are never imported.
 */
export function publicSeoProduct(product: PublicProduct): SeoProduct {
  const office = product.category === "office-sets";
  const compact = product.category === "accessories" || product.category === "crystal";
  const copy = office ? officePublicCopy(product) : product;
  return {
    handle: product.handle,
    status: "Active",
    deletedAt: null,
    title: copy.title,
    description: compact ? {
      ar: detailCopy(product, "ar").description,
      en: detailCopy(product, "en").description,
    } : copy.description,
    images: office ? officeGallery(product).product : compact ? detailGallery(product).product : product.images,
    variants: product.variants,
  };
}

// Request-scoped sharing between generateMetadata and the product page.
export const loadPublicProduct = cache(publicProductByHandle);
export const seoHandlers = createSeoHandlers({
  getConfig: runtimeSeoConfig,
  getProducts: async () => (await publicCatalog()).map(publicSeoProduct),
});
