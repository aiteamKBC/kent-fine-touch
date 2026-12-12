// Product media contract shared by the admin media manager, the API and the
// storefront. Safe to import from client and server code.
//
// Each product image may carry an explicit `kind` set by staff:
//   "product"    – a photo of the product (eligible to be the main image)
//   "dimensions" – a measurement or size drawing (صور المقاسات)
// When `kind` is absent the reviewed classification (see classification.ts)
// applies, and an unreviewed image counts as a product photo.
export type MediaKind = "product" | "dimensions";
export const mediaKinds: readonly MediaKind[] = ["product", "dimensions"];

export type ProductImage = {
  url: string;
  alt: string;
  position: number;
  kind?: MediaKind;
};

// Uploaded files are named by the SHA-256 of their stored bytes, so the same
// image uploaded twice is stored once.
export const uploadPattern = /^\/uploads\/([a-f0-9]{64})\.(jpg|png|webp)$/;
export const uploadTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export const maxUploadBytes = 10 * 1024 * 1024;

// The storefront's main image: the first product photo. A dimension image is
// used only when the product has no product photos at all.
export function mainImage<T extends { kind?: MediaKind }>(
  images: readonly T[],
): T | undefined {
  return images.find((i) => i.kind !== "dimensions") ?? images[0];
}

// Product photos first, then dimension images, numbered from 1.
export function arrangeImages<T extends ProductImage>(
  product: readonly T[],
  dimensions: readonly T[],
): T[] {
  return [
    ...product.map((i) => ({ ...i, kind: "product" as const })),
    ...dimensions.map((i) => ({ ...i, kind: "dimensions" as const })),
  ].map((i, n) => ({ ...i, position: n + 1 }));
}

// Staff thumbnail: the locally stored copy when there is one, otherwise a
// resized rendition from the Shopify CDN rather than the full original.
export function thumbnailUrl(
  url: string,
  previews: Readonly<Record<string, string>> = {},
) {
  if (previews[url]) return previews[url];
  if (!url.startsWith("https://cdn.shopify.com/")) return url;
  try {
    const resized = new URL(url);
    resized.searchParams.set("width", "480");
    return resized.toString();
  } catch {
    return url;
  }
}
