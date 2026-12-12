# SEO foundation and route integration

The foundation is now connected to Claude's server-loaded locale routes. `server.ts` adapts only products returned by the existing public loaders, without writing the catalog or changing authorization. It shares product reads between metadata and page rendering with request-scoped React cache. See `documentation/SEO_LOCALIZATION_INTEGRATION.md` for the current integration and launch restrictions.

## Available helpers

- `sitemapXml` / `sitemapEntries`: UTF-8 XML and canonical entries for the allowlisted public pages and only Active, non-deleted products in the configured locales. Reciprocal `hreflang` links and Arabic `x-default` are included when both locales are published. The storefront currently publishes Arabic only. Stock does not control visibility: exhausted products remain listed. Duplicate URLs are removed. No fabricated modification timestamps/priorities are emitted. Standard URL-count/size limits are checked.
- `robotsTxt`: excludes administration, APIs/private paths, customer/account/authentication routes, cart/wishlist/checkout, search, tracking/return request flows, and unapproved policy placeholders, including localized URLs, subpaths and query forms. Rendering assets remain crawlable. Robots rules are crawler instructions, not authorization or protection for private data.
- `pageSeoMetadata` / `productSeoMetadata`: Next.js-compatible metadata, descriptions parsed from real source HTML, canonical/hreflang URLs, Open Graph and sharing metadata. English source content falls back to Arabic without generated translations. Hidden/deleted products return noindex metadata without product content.
- `productJsonLd` / `serializeProductJsonLd`: real public product names, descriptions, image URLs and supplied material/color. No raw migration data, internal costs, invented numeric IDs, reviews, ratings, shipping or return promises. Script content serialization escapes HTML/script terminators.
- `createSeoHandlers`: request-time XML/text Responses with `no-store`, using an injected public catalog loader on every enabled sitemap request. Root `/sitemap.xml` and `/robots.txt` routes now use these handlers with `force-dynamic`.

## Domain and launch settings

No final production domain is assumed. The application uses `runtimeSeoConfig`, which reads `KENT_SITE_URL` and locks indexing/offers OFF pending the owner's domain and launch approval. Environment opt-ins cannot bypass this lock. The lower-level `readSeoConfig` remains for foundation tests/future approved activation and understands the following names; it never infers a domain from the reference store, localhost, request headers or deployment provider:

```text
KENT_SITE_URL=https://<approved-production-host>
KENT_SEO_INDEXING=false
KENT_SEO_OFFERS_ENABLED=false
```

These are configuration names, not changes to a shared `.env` file. Set the real domain only when approved. The URL must be an HTTPS origin without credentials, path, port, query or fragment. Without a domain and explicit indexing opt-in, robots disallows crawling, sitemap generation returns an empty valid XML document, and metadata is noindex with no guessed absolute URLs.

`KENT_SEO_OFFERS_ENABLED` defaults to false because the current milestone has no operational checkout. Enable it only when public prices and purchase availability are authoritative and represented on product pages. Positive, complete variants then produce EGP offers: exhausted tracked/deny => OutOfStock; untracked quantities do not imply exhaustion; tracked/continue with exhausted stock => BackOrder. Zero, non-finite, negative or incomplete prices/options are omitted from offers. Product identity remains product-level; component variants are not converted into standalone products or invented variant URLs. No expiry, discount or Google rich-result eligibility is claimed.

## Foundation integration contract

The following describes the reusable generator contract. The application adapter uses the stricter launch policy above, never `readSeoConfig` directly. It adds visibility markers only after public-loader filtering, uses reviewed English or original Arabic, and omits optional disputed color/material structured fields. Historical vendor/company data is unchanged; Kent Fine Touch is the public brand per the owner's instruction.

1. Supply the public-loader projection to `createSeoHandlers({ getConfig: runtimeSeoConfig, getProducts })`. It must include operational `status` and `deletedAt` after visibility filtering; do not pass an arbitrary stripped public DTO. `SeoProduct` is a minimal structural contract. Resolve verified local media URLs in the narrow server adapter and never serialize a private source catalog directly.
2. Register the handlers in new root `/sitemap.xml` and `/robots.txt` route files, with request-time behavior; avoid Next.js metadata-route default caching. Do not freeze the current catalog into static public files. The helpers return headers, but production integration must also avoid framework/CDN route caching that could retain newly hidden URLs.
3. Connect metadata helpers from `generateMetadata` after resolving current visibility. Return an actual 404 for Hidden/deleted product URLs. Their noindex metadata alone is not access control. Integrate safe serialized JSON-LD only for the resolved visible product.
4. Keep the runtime configuration aligned with the Arabic-only storefront. When both locales are published, metadata and sitemap alternates are reciprocal and include each page itself. Product source fallback does not create English translations.
5. Keep the explicit page allowlist synchronized with real routes/content. Current entries are home, catalog, three primary categories, about, contact and FAQ. Unapproved policy pages and customer-only flows stay excluded, with no canonical/hreflang. No environment file or authentication/permission changes are needed.

## Isolated checks from project root (Windows)

```powershell
node node_modules/tsx/dist/cli.mjs --test tests/seo/foundation.test.ts
node node_modules/typescript/bin/tsc --project tests/seo/tsconfig.json
```

Foundation tests use synthetic fixtures. Integration tests additionally check all 47 Active source products read-only. `npm.cmd test` includes all suites; Playwright exercises actual routes in the isolated mirror. Production verification also uses that mirror, never a production build in the running developer checkout.

Implementation references: installed Next.js 16.5 metadata/sitemap/robots documentation under `node_modules/next/dist/docs/app/`; [Sitemaps XML protocol](https://www.sitemaps.org/protocol.html), [Google localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions), and [Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product-snippet).
