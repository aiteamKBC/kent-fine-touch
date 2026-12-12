import "server-only";
import { createHash } from "node:crypto";
// Read-only use of the reviewed classifications maintained with the product
// detail work. These files are not modified here.
import officeReview from "../office-sets/image-classifications.json";
import detailReview from "../product-detail/media-review.json";
import type { MediaKind, ProductImage } from "./images";

const office: Readonly<Record<string, string | undefined>> = officeReview;
const detail: Readonly<Record<string, { kind: string } | undefined>> =
  detailReview;

// Same key as the reviewed files: the hash in a downloaded /media/ file name,
// otherwise the SHA-256 of the source URL.
function reviewKey(url: string) {
  return (
    /^\/media\/([a-f0-9]{64})\.[a-z0-9]+$/i.exec(url)?.[1] ??
    createHash("sha256").update(url).digest("hex")
  );
}

// The reviewed kind of an image, if a review exists for it.
export function reviewedKind(url: string): MediaKind | undefined {
  const key = reviewKey(url);
  const value = office[key] ?? detail[key]?.kind;
  return value === "product" || value === "dimensions" ? value : undefined;
}

// Resolution order: staff choice, then the reviewed classification, then
// "product". Every reader of product media should use this.
export function resolveImageKind(image: Pick<ProductImage, "url" | "kind">) {
  return image.kind ?? reviewedKind(image.url) ?? "product";
}

// Stored form: `kind` is kept only when staff chose something other than the
// default, so unchanged products stay byte-identical (and audit-quiet).
export function storedImage<T extends ProductImage>(image: T): ProductImage {
  const { url, alt, position, kind } = image;
  const fallback = reviewedKind(url) ?? "product";
  return kind && kind !== fallback
    ? { url, alt, position, kind }
    : { url, alt, position };
}

// Images annotated with their effective kind, for staff and storefront DTOs.
export function withKinds<T extends ProductImage>(images: readonly T[]) {
  return images.map((i) => ({ ...i, kind: resolveImageKind(i) }));
}
