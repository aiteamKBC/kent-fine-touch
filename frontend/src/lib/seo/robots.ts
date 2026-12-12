import { SEO_LOCALES, type SeoConfig } from "./contracts";

const privateRoots = ["/admin", "/api", "/private", "/internal"] as const;
const excludedLocalized = [
  "admin",
  "api",
  "private",
  "internal",
  "account",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "cart",
  "wishlist",
  "checkout",
  "order-confirmation",
  "tracking",
  "returns",
  "search",
  "policies",
] as const;

export function robotsTxt(config: SeoConfig): string {
  if (!config.siteUrl || !config.indexingEnabled)
    return "User-agent: *\nDisallow: /\n";
  // Exact match + subtree match without accidentally blocking a public prefix.
  const paths = [
    ...privateRoots,
    ...SEO_LOCALES.flatMap((locale) =>
      excludedLocalized.map((path) => `/${locale}/${path}`),
    ),
    ...excludedLocalized.map((path) => `/${path}`),
  ];
  const disallow = [...new Set(paths)].flatMap((path) => [
    `Disallow: ${path}$`,
    `Disallow: ${path}/`,
    `Disallow: ${path}?`,
  ]);
  return [
    "User-agent: *",
    "Allow: /",
    ...disallow,
    `Sitemap: ${config.siteUrl}/sitemap.xml`,
    "",
  ].join("\n");
}
