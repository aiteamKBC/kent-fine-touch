# SEO and localization integration — 2026-12-05

Connected to the store's page routes (originally the Next.js App Router, now Django page heads for the React app) without replacing its page loaders, minimal card DTOs, persistent cart/wishlist, staff permissions, audit handling or isolated test support.

- Public home, catalog, category, about/contact/FAQ and product routes publish Arabic metadata and Arabic canonical links. The English storefront redirects to Arabic, so public metadata and sitemap entries omit language alternates. Private/search/customer/policy-placeholder routes have no canonical/alternate URLs. Hidden/deleted products still return 404 before metadata or JSON-LD is produced.
- `/sitemap.xml` and `/robots.txt` use dynamic, no-store handlers and the existing visibility-filtered public loader. The generator allows only valid public pages and Active, non-deleted products, regardless of stock.
- **Launch is not approved.** The policy in `backend/web/seo.py` (`indexing()`) hard-disables indexing and offers, even if environment opt-ins are set. All pages inherit noindex/nofollow; robots disallows all; sitemap intentionally contains zero URLs. Enabling indexing requires the owner's explicit approval of the production origin and launch, followed by a deliberate policy change. Configure only the explicit HTTPS origin through `KENT_SITE_URL`; no final domain or request-host fallback is assumed. Without an origin, canonical/hreflang and URL-dependent JSON-LD are omitted.
- Product JSON-LD uses the actual visible product name, source description and real image URLs. Kent Fine Touch is the public-facing brand, as explicitly requested. Historical supplier/company fields are preserved. Optional color/material/weight/dimension/component assertions and offers are omitted pending source decisions and operational checkout. No reviews, ratings, identifiers or specifications are invented.
- The Arabic RTL storefront reuses the localization dictionaries, with local Tajawal fonts and Arabic option and attribute labels. Source values and variant IDs are unchanged.
- Public title/description projections require the existing `translation: complete` state for English. Missing/review English falls back to original Arabic; stored bilingual fields and review states are untouched. Neither proposal JSON bundle nor the value-translation glossary is imported into runtime product output. All 47 proposed translations and unresolved owner decisions remain pending.

Verification commands from the project root (historical, from the Next.js app of 5 December; today run `npm run typecheck`, `npm test` and `npm run test:browser`):

```powershell
npx.cmd next typegen frontend
npm.cmd run typecheck
npx.cmd tsc -p tests/seo/tsconfig.json
npx.cmd tsc -p tests/localization/tsconfig.json
npx.cmd tsc -p tests/localization-review/tsconfig.json
npm.cmd run lint
npm.cmd test
npx.cmd playwright test
$env:KENT_TEST_PORT='3101'
node node_modules/tsx/dist/cli.mjs tests/support/isolated-server.ts --production
```

`next typegen` refreshes obsolete generated route references after the refactor, without a build/server restart. The localization audit passes its dedicated strict TypeScript configuration. Unit/regression tests include SEO/localization/review suites; browser tests run on the disposable mirror with a test-only HTTPS origin and deliberate opt-ins that must remain ineffective. Run browser tests and the production mirror sequentially, never against port 3000 or real catalog data. Compare source CSV, local catalog, media and proposal hashes after tests. No commit, push or live translation application is part of this integration.

Verified: full TypeScript and all three dedicated TypeScript projects passed, lint passed, 82 unit/regression tests and 20 Playwright tests passed. The isolated Next.js production build passed; production smoke checks confirmed 47 Active products, bilingual metadata/JSON-LD, disabled indexing, denied anonymous staff data and disabled development-role selection. CSV, local catalog, both proposal bundles and all 652 media files had identical before/after hashes. Git HEAD/history was unchanged. The isolated production server was stopped after verification.
