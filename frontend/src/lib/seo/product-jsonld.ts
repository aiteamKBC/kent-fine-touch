import {
  isSeoPublic,
  type SeoConfig,
  type SeoLocale,
  type SeoProduct,
  type SeoVariant,
} from "./contracts";
import { canonicalUrl, publicImageUrl } from "./urls";
import { plainSeoText, seoText } from "./text";

export type ProductOffer = Readonly<{
  "@type": "Offer";
  url: string;
  price: string;
  priceCurrency: "EGP";
  availability: string;
  name?: string;
}>;
export type ProductJsonLd = Readonly<{
  "@context": "https://schema.org";
  "@type": "Product";
  "@id": string;
  url: string;
  name: string;
  description?: string;
  image?: string[];
  brand: { "@type": "Brand"; name: "Kent Fine Touch" };
  material?: string;
  color?: string;
  offers?: ProductOffer[];
}>;

function offer(variant: SeoVariant, url: string): ProductOffer | null {
  if (
    variant.incomplete ||
    !Number.isFinite(variant.price) ||
    variant.price <= 0 ||
    variant.options.some((o) => !o.name.trim() || !o.value.trim())
  )
    return null;
  if (variant.tracker && !Number.isFinite(variant.inventory)) return null;
  const availability =
    !variant.tracker || variant.inventory > 0
      ? "InStock"
      : variant.policy === "continue"
        ? "BackOrder"
        : "OutOfStock";
  const name = variant.options
    .filter((o) => o.value !== "Default Title")
    .map((o) => `${o.name}: ${o.value}`)
    .join(" / ");
  return {
    "@type": "Offer",
    url,
    price: String(variant.price),
    priceCurrency: "EGP",
    availability: `https://schema.org/${availability}`,
    ...(name ? { name: plainSeoText(name, 300) } : {}),
  };
}

export function productJsonLd(
  config: SeoConfig,
  locale: SeoLocale,
  product: SeoProduct,
): ProductJsonLd | null {
  if (!isSeoPublic(product)) return null;
  const url = canonicalUrl(config, locale, { productHandle: product.handle });
  if (!url) return null;
  const name = plainSeoText(seoText(product.title, locale), 300);
  if (!name) return null;
  const description = plainSeoText(seoText(product.description, locale), 5000);
  const image = [
    ...new Set(
      product.images
        .map((i) => publicImageUrl(config, i.url))
        .filter((url): url is string => Boolean(url)),
    ),
  ];
  const offers = config.offersEnabled
    ? product.variants
        .map((v) => offer(v, url))
        .filter((o): o is ProductOffer => o !== null)
    : [];
  const material = product.attributes?.Material
    ? plainSeoText(product.attributes.Material, 500)
    : "";
  const color = product.attributes?.Color
    ? plainSeoText(product.attributes.Color, 500)
    : "";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    url,
    name,
    brand: { "@type": "Brand", name: "Kent Fine Touch" },
    ...(description ? { description } : {}),
    ...(image.length ? { image } : {}),
    ...(material ? { material } : {}),
    ...(color ? { color } : {}),
    ...(offers.length ? { offers } : {}),
  };
}

/** Safe script contents: caller still controls whether/where JSON-LD is rendered. */
export function serializeProductJsonLd(
  value: ProductJsonLd | null,
): string | null {
  return value
    ? JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029")
    : null;
}
