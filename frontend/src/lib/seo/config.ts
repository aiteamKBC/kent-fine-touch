import { SEO_LOCALES, type SeoConfig, type SeoLocale } from "./contracts";

export function createSeoConfig(
  input: {
    siteUrl?: string;
    locales?: readonly SeoLocale[];
    indexingEnabled?: boolean;
    offersEnabled?: boolean;
  } = {},
): SeoConfig {
  let siteUrl: string | null = null;
  if (input.siteUrl?.trim()) {
    const url = new URL(input.siteUrl.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.port ||
      !url.hostname.includes(".") ||
      /^\d+(\.\d+){3}$/.test(url.hostname) ||
      !url.hostname
        .split(".")
        .every((label) => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/i.test(label)) ||
      /^(localhost|127\.|0\.|\[|.*\.localhost$)/i.test(url.hostname)
    ) {
      throw new Error(
        "SEO siteUrl must be an explicit HTTPS production origin, without credentials, path, port, query or fragment.",
      );
    }
    siteUrl = url.origin;
  }
  if (input.indexingEnabled && !siteUrl) {
    throw new Error(
      "Set an approved KENT_SITE_URL before enabling SEO indexing.",
    );
  }
  return Object.freeze({
    siteUrl,
    locales: Object.freeze([...new Set(input.locales ?? SEO_LOCALES)]),
    indexingEnabled: Boolean(input.indexingEnabled),
    offersEnabled: Boolean(input.offersEnabled),
  });
}

/** Read only explicitly named server environment variables, never request Host. */
export function readSeoConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): SeoConfig {
  return createSeoConfig({
    siteUrl: env.KENT_SITE_URL,
    indexingEnabled: env.KENT_SEO_INDEXING === "true",
    offersEnabled: env.KENT_SEO_OFFERS_ENABLED === "true",
  });
}
