import "server-only";
import { createHash } from "node:crypto";
import type { PublicProduct, Bilingual } from "../model";
import { officeDescription, type OfficeGallery } from "./presentation";
import reviewed from "./image-classifications.json";
import contents from "./reviewed-contents.json";

const classifications: Readonly<Record<string, string>> = reviewed;
const verifiedContents: Readonly<Record<string, Bilingual[]>> = contents;
// The images of these historical sets show stitching or material samples.
// Keep them out of the wooden presentation even if their visibility changes.
const materialReview = new Set([
  "prd_7983802f730bf29fbfaf",
  "prd_a5ae253a1eed54aec885",
]);

type OfficeSetProduct = Pick<
  PublicProduct,
  "id" | "title" | "images" | "officeSetCopy"
>;

export function officeWoodConfirmed(product: OfficeSetProduct) {
  return (
    product.id.startsWith("prd_") &&
    !hasMaterialConflict(product) &&
    product.images.some(
      (image) => classifications[imageKey(image.url)] === "product",
    )
  );
}

function hasMaterialConflict(product: OfficeSetProduct) {
  return (
    materialReview.has(product.id) ||
    /leather|جلد/iu.test(product.title.ar + product.title.en)
  );
}

function imageKey(url: string) {
  // The media importer names its local files with the SHA-256 of the source URL.
  const local = /^\/media\/([a-f0-9]{64})\.[a-z0-9]+$/i.exec(url);
  return local?.[1] ?? createHash("sha256").update(url).digest("hex");
}

// Every image on the product in the administration is approved: the gallery
// shows them all, in the staff's order, split by the kind staff gave them
// (product photos or dimensions; see lib/media/classification.ts).
export function officeGallery(product: PublicProduct): OfficeGallery {
  const result: OfficeGallery = { product: [], dimensions: [] };
  for (const image of product.images)
    result[image.kind === "dimensions" ? "dimensions" : "product"].push({
      url: image.url,
      alt: image.alt,
    });
  return result;
}

export function officeContents(product: OfficeSetProduct) {
  const reviewed = verifiedContents[product.id] ?? [];
  const edited = product.officeSetCopy?.contentsAr;
  if (!edited) return reviewed;
  return edited.map((ar) => ({
    ar,
    en: reviewed.find((item) => item.ar === ar)?.en ?? "",
  }));
}

export function officePublicCopy(product: OfficeSetProduct) {
  const edited = product.officeSetCopy?.descriptionAr;
  return {
    title: hasMaterialConflict(product)
      ? { ar: "طقم مكتب", en: "Office Desk Set" }
      : product.title,
    description:
      edited !== undefined
        ? {
            ar: edited,
            en: edited === officeDescription.ar ? officeDescription.en : "",
          }
        : officeWoodConfirmed(product)
          ? officeDescription
          : { ar: "", en: "" },
  };
}
