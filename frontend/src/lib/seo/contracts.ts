/** Independent structural contracts: no runtime import of shared product/data code. */
export const SEO_LOCALES = ["ar", "en"] as const;
export type SeoLocale = (typeof SEO_LOCALES)[number];
export type SeoText = Readonly<{ ar: string; en: string }>;

export type SeoVariant = Readonly<{
  price: number;
  inventory: number;
  tracker: string;
  policy: string;
  incomplete: boolean;
  options: readonly Readonly<{ name: string; value: string }>[];
}>;

/** Visibility markers are mandatory. A public DTO without them fails closed. */
export type SeoProduct = Readonly<{
  handle: string;
  status: "Active" | "Hidden";
  deletedAt: string | null;
  title: SeoText;
  description: SeoText;
  images: readonly Readonly<{ url: string; alt?: string }>[];
  variants: readonly SeoVariant[];
  attributes?: Readonly<Record<string, string>>;
}>;

export type SeoConfig = Readonly<{
  siteUrl: string | null;
  locales: readonly SeoLocale[];
  indexingEnabled: boolean;
  offersEnabled: boolean;
}>;

export function validProductHandle(handle: string): boolean {
  return (
    typeof handle === "string" &&
    handle.length > 0 &&
    handle.length <= 300 &&
    /^[\p{L}\p{M}\p{N}_-]+$/u.test(handle)
  );
}

export function isSeoPublic(product: SeoProduct): boolean {
  return (
    product.status === "Active" &&
    product.deletedAt === null &&
    validProductHandle(product.handle) &&
    Boolean(product.title.ar.trim() || product.title.en.trim())
  );
}
