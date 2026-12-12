import type { Metadata } from "next";
import type { SeoConfig, SeoLocale, SeoProduct } from "./contracts";
import { isSeoPublic } from "./contracts";
import { SEO_PUBLIC_PAGES, type SeoPageId } from "./pages";
import {
  canonicalUrl,
  hreflangUrls,
  publicImageUrl,
  type SeoTarget,
} from "./urls";
import { plainSeoText, seoText } from "./text";

const openGraphLocales = { ar: "ar_EG", en: "en_EG" } as const;

export function excludedSeoMetadata(): Metadata {
  // Intentionally omit product names, images and language/canonical URLs.
  return {
    robots: { index: false, follow: false },
    alternates: null,
    openGraph: null,
    twitter: null,
  };
}

function metadata(
  config: SeoConfig,
  locale: SeoLocale,
  target: SeoTarget,
  title: string,
  description: string,
  images: string[] = [],
): Metadata {
  if (!config.locales.includes(locale)) return excludedSeoMetadata();
  const canonical = canonicalUrl(config, locale, target);
  const languages = hreflangUrls(config, target);
  const alternateLocale = config.locales
    .filter((supported) => supported !== locale)
    .map((supported) => openGraphLocales[supported]);
  const fullTitle = `${title} | Kent Fine Touch`;
  return {
    title: { absolute: fullTitle },
    description,
    ...(config.siteUrl ? { metadataBase: new URL(config.siteUrl) } : {}),
    ...(canonical
      ? { alternates: { canonical, languages } }
      : { alternates: null }),
    robots: { index: config.indexingEnabled, follow: config.indexingEnabled },
    openGraph: {
      type: "website",
      siteName: "Kent Fine Touch",
      title: fullTitle,
      description,
      locale: openGraphLocales[locale],
      ...(alternateLocale.length ? { alternateLocale } : {}),
      ...(canonical ? { url: canonical } : {}),
      ...(images.length ? { images: images.map((url) => ({ url })) } : {}),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title: fullTitle,
      description,
      ...(images.length ? { images } : {}),
    },
  };
}

export function pageSeoMetadata(
  config: SeoConfig,
  locale: SeoLocale,
  page: SeoPageId,
): Metadata {
  if (!Object.hasOwn(SEO_PUBLIC_PAGES, page)) return excludedSeoMetadata();
  const content = SEO_PUBLIC_PAGES[page];
  return metadata(
    config,
    locale,
    { page },
    content.title[locale],
    content.description[locale],
  );
}

export function productSeoMetadata(
  config: SeoConfig,
  locale: SeoLocale,
  product: SeoProduct,
): Metadata {
  if (!isSeoPublic(product)) return excludedSeoMetadata();
  const title = plainSeoText(seoText(product.title, locale), 160);
  const description =
    plainSeoText(seoText(product.description, locale)) || title;
  const images = product.images
    .map((image) => publicImageUrl(config, image.url))
    .filter((url): url is string => Boolean(url));
  return metadata(
    config,
    locale,
    { productHandle: product.handle },
    title,
    description,
    [...new Set(images)].slice(0, 4),
  );
}
