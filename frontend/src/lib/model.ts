export type Locale = "ar" | "en";
export type Bilingual = { ar: string; en: string };
export type Category = "office-sets" | "accessories" | "crystal" | "review";
export type Role = "SUPER_ADMIN" | "ADMIN" | "EDITOR";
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
  status: "Active" | "Hidden";
  category: Category;
  type: string;
  images: { url: string; alt: string; position: number }[];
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
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 0,
  }).format(value);
}
export function available(v: Variant) {
  return (
    !v.incomplete &&
    v.price > 0 &&
    (!v.tracker || v.policy === "continue" || v.inventory > 0)
  );
}
export function maxQuantity(v: Variant) {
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
    title: p.title,
    description: p.description,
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
