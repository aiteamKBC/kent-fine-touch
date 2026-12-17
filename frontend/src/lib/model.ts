import { reviewedPublicCopy } from "./localization/public-copy";
import { mainImage, type ProductImage } from "./media/images";

export type Locale = "ar" | "en";
export type Bilingual = { ar: string; en: string };
export type Category = "office-sets" | "accessories" | "crystal" | "review";
export type Role = "SUPER_ADMIN" | "ADMIN";
// Roles that may appear in preserved audit history. EDITOR was removed from the
// active authorization system and is never accepted for new sessions.
export type HistoricalRole = Role | "EDITOR";
export type OfficeSetCopy = {
  descriptionAr?: string;
  contentsAr?: string[];
};
export type Variant = {
  id: string;
  options: { name: string; value: string }[];
  sku: string;
  price: number;
  inventory: number;
  tracker: string;
  policy: string;
  image: string;
  incomplete: boolean;
};
export type Product = {
  id: string;
  handle: string;
  title: Bilingual;
  description: Bilingual;
  officeSetCopy?: OfficeSetCopy;
  status: "Active" | "Hidden";
  category: Category;
  type: string;
  // `kind` marks product photos and dimension images (lib/media/images.ts).
  images: ProductImage[];
  variants: Variant[];
  attributes: Record<string, string>;
  tags: string[];
  translation: "missing" | "review" | "complete";
  deletedAt: string | null;
  customization: {
    enabled: boolean;
    name: boolean;
    text: boolean;
    logo: boolean;
    instructions: boolean;
    limit: number;
    charge: number;
    preparation: Bilingual;
  };
  source?: {
    status: string;
    rows: Record<string, string>[];
    importedAt: string;
  };
};
export type PublicProduct = Omit<
  Product,
  "source" | "deletedAt" | "translation" | "tags" | "status"
>;
// Staff-facing product. Raw source rows (CSV columns such as costs, weights and
// private metafields) never leave the server; only minimal provenance remains.
export type AdminProduct = Omit<Product, "source" | "officeSetCopy"> & {
  origin: { system: "shopify"; status: string; importedAt: string } | null;
  // Staff thumbnails by image URL (local copies or resized CDN renditions).
  // Display only: the API ignores it on save.
  previews?: Record<string, string>;
  officeSetFields?: Required<OfficeSetCopy>;
  // Sent back on save: the server refuses it if the product changed since
  // (each variant's stockBase likewise turns a stock edit into a difference).
  version?: string;
};
export const categoryLabels: Record<Category, Bilingual> = {
  "office-sets": { ar: "أطقم المكتب", en: "Office Sets" },
  accessories: { ar: "إكسسوارات المكتب", en: "Office Accessories" },
  crystal: { ar: "ستاندات كريستال", en: "Crystal Stands" },
  review: { ar: "منتجات أخرى", en: "Other Products" },
};
export const defaultCustomization = (): Product["customization"] => ({
  enabled: false,
  name: true,
  text: false,
  logo: false,
  instructions: false,
  limit: 40,
  charge: 0,
  preparation: { ar: "", en: "" },
});
export function localized(value: Bilingual, locale: Locale) {
  return value[locale] || value.ar || value.en;
}
export function money(value: number, locale: Locale) {
  // Arabic keeps the Egyptian pound label but uses Latin digits, as in the
  // approved storefront design (e.g. "1,250 ج.م.").
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 0,
  }).format(value);
}
// Only the fields stock and purchase rules depend on, so lightweight DTOs work.
type StockFields = Pick<
  Variant,
  "price" | "inventory" | "tracker" | "policy" | "incomplete"
>;
export function available(v: StockFields) {
  return (
    !v.incomplete &&
    v.price > 0 &&
    (!v.tracker || v.policy === "continue" || v.inventory > 0)
  );
}
export function maxQuantity(v: StockFields) {
  return v.tracker && v.policy !== "continue" ? Math.max(0, v.inventory) : 99;
}
export function isPublic(p: Product) {
  return p.status === "Active" && !p.deletedAt;
}
export function publicProduct(p: Product): PublicProduct {
  // Explicit allowlist. Never serialize private migration metadata or costs.
  return {
    id: p.id,
    handle: p.handle,
    title: reviewedPublicCopy(p.title, p.translation),
    description: reviewedPublicCopy(p.description, p.translation),
    ...(p.category === "office-sets" && p.officeSetCopy
      ? { officeSetCopy: p.officeSetCopy }
      : {}),
    category: p.category,
    type: p.type,
    images: p.images,
    variants: p.variants.map((v) => ({
      id: v.id,
      options: v.options,
      sku: "",
      price: v.price,
      inventory: v.inventory,
      tracker: v.tracker,
      policy: v.policy,
      image: v.image,
      incomplete: v.incomplete,
    })),
    attributes: p.attributes,
    customization: p.customization,
  };
}
// Lightweight public listing DTO for cards, catalog filtering, cart and
// wishlist: no descriptions, a single image and only purchase-relevant fields.
export type CardVariant = Pick<
  Variant,
  "id" | "options" | "price" | "inventory" | "tracker" | "policy" | "incomplete"
>;
export type CardProduct = {
  id: string;
  handle: string;
  title: Bilingual;
  category: Category;
  image: { url: string; alt: string } | null;
  variants: CardVariant[];
  attributes: Record<string, string>;
  customizationCharge: number;
};
// Lowest positive variant price; Infinity when no variant has a price yet.
export const lowestPrice = (p: CardProduct) =>
  Math.min(...p.variants.filter((v) => v.price > 0).map((v) => v.price));

// Price order shared by the homepage strip and catalog pages. Products without
// a price always come last, whichever direction is chosen.
export function byPrice(direction: "high" | "low") {
  return (a: CardProduct, b: CardProduct) => {
    const pa = lowestPrice(a);
    const pb = lowestPrice(b);
    const fa = Number.isFinite(pa);
    const fb = Number.isFinite(pb);
    if (!fa || !fb) return fa === fb ? 0 : fa ? -1 : 1;
    return direction === "high" ? pb - pa : pa - pb;
  };
}

export function cardProduct(p: PublicProduct): CardProduct {
  // Dimension images never become the card image while product photos exist.
  const image = mainImage(p.images);
  return {
    id: p.id,
    handle: p.handle,
    title: p.title,
    category: p.category,
    image: image ? { url: image.url, alt: image.alt } : null,
    variants: p.variants.map((v) => ({
      id: v.id,
      options: v.options,
      price: v.price,
      inventory: v.inventory,
      tracker: v.tracker,
      policy: v.policy,
      incomplete: v.incomplete,
    })),
    attributes: p.attributes,
    // Personalization is free on every product (owner rule).
    customizationCharge: 0,
  };
}
export function adminProduct(p: Product): AdminProduct {
  // Explicit allowlist for staff responses. Never spread `source`.
  return {
    id: p.id,
    handle: p.handle,
    title: p.title,
    description: p.description,
    status: p.status,
    category: p.category,
    type: p.type,
    images: p.images,
    variants: p.variants.map((v) => ({
      id: v.id,
      options: v.options,
      sku: v.sku,
      price: v.price,
      inventory: v.inventory,
      tracker: v.tracker,
      policy: v.policy,
      image: v.image,
      incomplete: v.incomplete,
    })),
    attributes: p.attributes,
    tags: p.tags,
    translation: p.translation,
    deletedAt: p.deletedAt,
    customization: p.customization,
    origin: p.source
      ? {
          system: "shopify",
          status: p.source.status,
          importedAt: p.source.importedAt,
        }
      : null,
  };
}
