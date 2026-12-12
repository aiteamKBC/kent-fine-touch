import { isSeoPublic, type SeoConfig, type SeoProduct } from "./contracts";
import { SEO_PAGE_IDS, SEO_PUBLIC_PAGES, type SeoPageId } from "./pages";
import { canonicalUrl, hreflangUrls, type SeoTarget } from "./urls";

export type SeoSitemapEntry = Readonly<{
  url: string;
  languages?: Readonly<Record<"ar" | "en" | "x-default", string>>;
}>;

export function sitemapEntries(
  config: SeoConfig,
  products: readonly SeoProduct[],
  pages: readonly SeoPageId[] = SEO_PAGE_IDS,
): SeoSitemapEntry[] {
  if (!config.siteUrl || !config.indexingEnabled) return [];
  const targets: SeoTarget[] = [
    ...pages
      .filter((page) => Object.hasOwn(SEO_PUBLIC_PAGES, page))
      .map((page) => ({ page })),
    ...products.filter(isSeoPublic).map((p) => ({ productHandle: p.handle })),
  ];
  const entries = new Map<string, SeoSitemapEntry>();
  for (const target of targets) {
    const languages = hreflangUrls(config, target);
    for (const locale of config.locales) {
      const url = canonicalUrl(config, locale, target);
      if (!url || url.length >= 2048) continue;
      entries.set(url, { url, ...(languages ? { languages } : {}) });
    }
  }
  return [...entries.values()];
}

function xmlEscape(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[char]!,
  );
}

export function sitemapXml(
  config: SeoConfig,
  products: readonly SeoProduct[],
  pages: readonly SeoPageId[] = SEO_PAGE_IDS,
): string {
  const entries = sitemapEntries(config, products, pages);
  if (entries.length > 50000)
    throw new Error("Split the sitemap before exceeding 50,000 URLs.");
  const content = entries
    .map((entry) => {
      const alternates = Object.entries(entry.languages ?? {}).map(
        ([lang, href]) =>
          `    <xhtml:link rel="alternate" hreflang="${lang}" href="${xmlEscape(href)}" />`,
      );
      return [
        "  <url>",
        `    <loc>${xmlEscape(entry.url)}</loc>`,
        ...alternates,
        "  </url>",
      ].join("\n");
    })
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${content}${content ? "\n" : ""}</urlset>\n`;
  if (new TextEncoder().encode(xml).length > 50 * 1024 * 1024)
    throw new Error("Split the sitemap before exceeding the XML size limit.");
  return xml;
}
