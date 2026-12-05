# Implementation status — 5 December 2026

## Working locally

- Next.js **16.5.0** App Router, React **19.3.1**, TypeScript, Tailwind CSS **4.3.5**, npm workspaces and root lockfile. Per the owner's font preference, self-hosted **Tajawal** serves Arabic and Latin text throughout the storefront and administration, with local 400/500/700 font files and OFL license; original logo variants preserved in `assets/brand/` and original export preserved privately in `migration/shopify/`.
- Light Premium responsive Arabic/RTL and English/LTR storefront. Root server HTML direction comes from the URL; language choice is remembered. Bilingual navigation, controls, form layouts and EGP formatting. Source Arabic remains the explicit fallback for missing English product content.
- Homepage in approved order: hero, categories, products, story, why choose us; header/footer. Genuine review content is unavailable, so no reviews section is rendered. No prohibited merchandising sections, metrics or fabricated promises.
- All-product/category/detail routes, ordered image galleries, real options/variants, source HTML sanitized before display, source materials/color and source-provided dimensions/components in the description. Same-category related items only for known categories. Search, category/material/color/availability filters and price sorting.
- Persistent browser cart and wishlist. Cart line identity includes product, variant and sorted personalization. Stock is re-evaluated on refresh; unavailable/hidden entries cannot proceed. Zero/incomplete variants cannot be added. These interactions do not create orders.
- Local staff role preview, signed HttpOnly cookie, loopback-only server, same-origin mutation checks, server-enforced shared permissions. Product administration lists the full catalog, including Hidden products, with computed counts, search/status/category filters, images/prices/stock, add/edit forms, bilingual fields, variants/options, inventory tracking/policy, image URL/alt/order management, category assignment, visibility controls and confirmed soft deletion.
- New product default Active. Editorial overrides/audit entries persist server-side in ignored files and affect storefront on refresh. Re-import preserves edits and soft-deletion records. Audit includes local actor/role/timestamp/before/after. No administrative catalog is serialized for anonymous administration visits or public catalog responses.
- Per-product opt-in customization: name/text/logo/instructions, character limits, charges and bilingual preparation text. Imported products default to disabled. Logo upload is only a size/type-limited browser-storage preview; production object storage is pending.
- Importer and resumable prioritized media downloader. Architecture/API/storage contracts and shared project/agent instructions.

## Actual source reconciliation

| Measure | Recomputed result |
| --- | ---: |
| CSV records (excluding header) | 1,334 |
| Products / distinct handles | 213 |
| Variants | 250 |
| Additional image-only rows | 1,084 |
| Original active / draft / unlisted / archived | 47 / 162 / 2 / 2 |
| Operational Active / Hidden | 47 / 166 |
| Distinct Image Src URLs | 1,314 |
| Distinct images including variant/embedded HTML sources | 1,701 |
| Zero-priced variants flagged | 131 |
| Inventory anomalies flagged | 3 |
| Duplicated non-empty SKU values | 1 |
| Missing-field entries (primarily SKU) | 233 |
| Products with uncertain classification / empty source Type | 81 |
| Products missing English translations | 213 |

Active category counts: Office Sets 22, Office Accessories 12, Crystal Stands 10, unclassified/other 3. Known source product types map to product categories; tags never become purported Shopify collections. The 81 uncertain records remain available for staff classification.

Before organizing the source files, SHA-256 comparisons confirmed that both root logo files matched their counterparts in `assets/brand/`, and the root CSV matched `migration/shopify/products_export_1.csv` byte for byte. Only those identical root duplicates were removed; canonical originals and the runtime logo copies were retained without replacement. The private CSV SHA-256 remains `8B8A69238FA3346D5916A1DD0E7FCD79A8709DA603AAF3985A7F965AD36E587A`. Stable product and variant IDs derive from handle/options/occurrence, not SKU. Full raw source rows preserve private historical prices, costs, weights, inventory, metafields and original status. There are no invented Shopify numeric IDs.

**652** distinct source images now have independently stored, decoded and verified local WebP preview copies, covering every gallery/variant photo for all 47 Active products. This continuation added 492 images to the previous 160. Public product image URLs all resolve to local `/media/` paths. The remaining 1,049 distinct catalog source URLs belong outside the Active image set; administration still uses source photo URLs. Full-size archival media migration and S3 storage are not complete.

While completing this step, an actual temporary Windows `EPERM` rename failure exposed a checkpoint queue that stopped attempting later saves. The migration tool now retries temporary locks, preserves the previous valid manifest on failure, allows later checkpoints to proceed, and saves the final manifest atomically. Checkpoint warnings and image download failures are reported separately. A rerun verified all 652 files, downloaded no duplicate images, and reported zero image failures or checkpoint warnings. The storefront code and design were not changed.

## Preview-only interfaces

- Customer login, registration, Google button (disabled/unconfigured), recovery/reset, verification messaging and account/profile/address/order/detail empty states.
- Checkout/account requirement, confirmation empty state, tracking and return/exchange request layouts. No guest checkout or fake order/payment success.
- Contact form validates locally and explicitly does not deliver a message. Contact phone numbers were read from the reference store: https://kentwnl.com/.
- Policy pages reserve space for approved text and do not publish draft policy claims.
- Staff selection deliberately permits switching development roles. It is not production staff authentication and is disabled outside development. Restricted operations return 403 for Editor; allowed but unimplemented operations show a pending-integration state, never fabricated data.
- Homepage section configuration and bilingual CMS types exist; a working CMS editing/publishing service is pending.

## Verification performed

- Seven focused automated tests passed: actual export reconciliation, stable identities, multiline/quoted UTF-8 CSV, image extraction, sanitization, visibility, permissions, tracked/untracked/continue stock behavior, positive-price purchase rules and Active defaults.
- Three additional media checkpoint regression tests passed for temporary Windows locks, preserving valid JSON and resuming after failure, and serialized concurrent saves. The current focused test suite totals ten passing tests; TypeScript checks also passed for the added migration code/tests.
- Five Playwright browser/integration tests passed in Chromium: anonymous/Hidden protection, Editor API restrictions, persistent price/stock/status changes and audit, tracked exhaustion, UI product creation, customization-distinct cart lines, import preserving editorial changes, search, variants, cart/wishlist refresh, language switching, mobile menu, mobile RTL/LTR overflow and dialog keyboard focus/Escape.
- Desktop 1440×1000 and mobile 390×844 screenshots were generated and visually inspected. Corrected logo selection, story-image overflow and dialog initial focus. Screenshots/traces are ignored under `test-results/`.
- TypeScript (application + importer/tests), ESLint and optimized production build passed. npm audit: no known vulnerabilities in installed dependencies.
- Separate production server check confirmed public pages return 200, private product API returns 401 anonymously, and development role-session creation returns 403. The production server is stopped after verification; the requested dev server remains available on port 3000.
- Browser checks create temporary local products and soft-delete them, preserving audit references. The non-deleted catalog remains 213 products. No imported product was edited by those checks.
- After source-file organization: importing from the canonical CSV and all seven focused tests passed again. A read-only Chromium check loaded the logos on Arabic, English and administration pages; both served PNGs matched their original SHA-256 values. The public API still returned 47 products. No application code, layout or behavior changed in the organization commit.
- After the separate media continuation: all 652 Active image files were re-opened and their dimensions verified. The public API returned 47 products with zero remote gallery/variant photo URLs. In Chromium with Shopify CDN blocked, the main and last gallery images loaded for representative Office Sets, Office Accessories and Crystal Stands products.
- After switching to Tajawal: lint, TypeScript and the production build passed. Chromium's rendered-font inspection confirmed Tajawal on Arabic, English and administration pages at desktop (1440px) and mobile (390px) widths, without horizontal overflow or external font requests. Previous Noto font files/dependency were replaced with locally licensed Tajawal Arabic/Latin assets.

## Pending production scope

NestJS, PostgreSQL, Prisma and S3-compatible media; real customer/staff sessions, email/password/Google, recovery/verification, order/inventory reservation logic, media upload validation/storage, approved CMS/policy copy, real reviews and English translation review. No essential logo or product-export asset is missing.

All approved payments (COD, Visa/Mastercard, wallets/Vodafone Cash, InstaPay, installments) and shipping (fixed/region rates, integrations, estimates, free thresholds, tracking, unsupported zones, returns/exchanges) remain unconfigured. Further customer/address/order/collection/location/transaction/refund/shipment/review/content migration requires actual source data. No password/card transfer is assumed.

The file adapter is a single-process local preview, not a production commerce database. Editorial overrides take precedence as complete product records; upstream changes to an edited product need deliberate reconciliation. Production concurrency, transactional money/stock, backups, secure identity and payment/shipping integrations must replace preview behavior before launch.

## Run

From project root: `npm.cmd run dev`. Store: http://127.0.0.1:3000/ar. English: http://127.0.0.1:3000/en. Administration: http://127.0.0.1:3000/admin.

Official implementation references: https://nextjs.org/docs/app/getting-started/installation and https://tailwindcss.com/docs/installation/framework-guides/nextjs; installed-version Next.js guides were also read under `node_modules/next/dist/docs/` for cookies, route handlers, fonts and Proxy.
