import type { SeoConfig, SeoLocale } from "./contracts";
import { validProductHandle } from "./contracts";
import { SEO_PUBLIC_PAGES, type SeoPageId } from "./pages";

export type SeoTarget =
  Readonly<{ page: SeoPageId }> | Readonly<{ productHandle: string }>;

export function localizedPath(locale: SeoLocale, target: SeoTarget): string {
  if (locale !== "ar" && locale !== "en")
    throw new Error("Unsupported SEO locale.");
  let path: string;
  if ("page" in target) {
    if (!Object.hasOwn(SEO_PUBLIC_PAGES, target.page))
      throw new Error("Not an approved public SEO page.");
    path = SEO_PUBLIC_PAGES[target.page].path;
  } else {
    if (!validProductHandle(target.productHandle))
      throw new Error("Invalid product handle.");
    path = `product/${encodeURIComponent(target.productHandle)}`;
  }
  return `/${locale}${path ? `/${path}` : ""}`;
}

export function canonicalUrl(
  config: SeoConfig,
  locale: SeoLocale,
  target: SeoTarget,
): string | null {
  const path = localizedPath(locale, target);
  return config.siteUrl && config.locales.includes(locale)
    ? `${config.siteUrl}${path}`
    : null;
}

/** Reciprocal language URLs, with Arabic as the default destination. */
export function hreflangUrls(
  config: SeoConfig,
  target: SeoTarget,
): Record<"ar" | "en" | "x-default", string> | undefined {
  const ar = canonicalUrl(config, "ar", target);
  const en = canonicalUrl(config, "en", target);
  return ar && en ? { ar, en, "x-default": ar } : undefined;
}

export function publicImageUrl(
  config: SeoConfig,
  source: string,
): string | null {
  if (!config.siteUrl || !source || source.startsWith("//")) return null;
  try {
    // Only public media paths or actual HTTPS source images. No private-file paths.
    if (
      !source.startsWith("/media/") &&
      !source.startsWith("/brand/") &&
      !source.startsWith("https://")
    )
      return null;
    const url = new URL(source, config.siteUrl);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (
      source.startsWith("/") &&
      !["/media/", "/brand/"].some((prefix) => url.pathname.startsWith(prefix))
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
