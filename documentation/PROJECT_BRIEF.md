# Kent Fine Touch — approved project brief

## Business and platform

Executive office desk sets, individual office accessories, crystal stands and clocks. Reference store: https://kentwnl.com/. Shopify is a migration source only. The final platform is independent: custom frontend/backend/database, customer accounts, administration, orders, inventory, payments, shipping and CMS.

The immediate milestone is a polished functional local frontend, actual CSV import and persistent product-management preview. No Shopify API, developer account, payment credentials, production database or GitHub remote is required. Use the existing checkout and do not inspect unrelated computer folders. Per the owner's subsequent organization instruction, preserve original logos in `assets/brand/` and the private original export in `migration/shopify/`, with no redundant root copies. Compare existing destinations before moving: identical duplicates may be removed, but differing files must never be overwritten or discarded. Keep the exact runtime logo copies in `frontend/public/brand/`.

## Foundation

Next.js App Router, React, TypeScript, Tailwind CSS, reusable accessible UI, npm and a tracked lockfile. App in `frontend/`; architecture contracts in `backend/` and `database/`; importer and private canonical CSV in `migration/shopify/`; brand assets in `assets/brand/`; documentation in `documentation/`. Root scripts: dev, build, lint, typecheck, import:products. Windows commands use npm.cmd/npx.cmd.

Future backend direction: **NestJS + PostgreSQL + Prisma + S3-compatible media storage**. No incomplete production service should block the UI milestone.

## Design and localization

Light Premium: white #FFFFFF, warm cream #F5F1EB, brand orange #F07820, charcoal #171717, subtle warm-gray borders. Spacious, refined, restrained accents; actual supplied logos, real photography, contain complete desk sets without cropping components. No fabricated reviews, certifications, sales figures or promises. Responsive phone/tablet/desktop layouts, keyboard focus, appropriate Arabic font and Latin support.

Arabic default/RTL, English/LTR, working switcher, translated navigation/forms/validation, locale-aware EGP. Independent Arabic/English content. Preserve Arabic source and fall back to it when English is missing. Track missing translations; generated translations require internal review and must not invent specifications. Use logical CSS properties.

## Import rules

Canonical source `migration/shopify/products_export_1.csv`. Recompute all reconciliation counts; expectations from the original audit: 1,334 rows, 213 handles, 250 variants, statuses active 47/draft 162/unlisted 2/archived 2, 1,314 distinct Image Src URLs. Expectations belong in reconciliation tests, never the importer logic or displayed counts.

Use a real UTF-8 CSV parser supporting quoted fields and multiline HTML. Group by handle; distinguish primary, variant and supplemental-image rows. Preserve source option names/values, prices, historical compare-at prices, inventory/tracking/policy, materials, colors, weights, source descriptions and all relevant metafields. No SKU unique keys; stable internal IDs and actual source references only; never invent Shopify numeric IDs. Preserve variants representing components without turning them into separate products.

Extract Image Src, Variant Image and embedded HTML images with order/alt text. Parse and sanitize displayed HTML. Reruns must be idempotent and preserve local editorial changes. Report missing fields, ambiguities, duplicate SKUs, zero prices and stock anomalies. Normalize clearly equivalent types; preserve uncertain classifications for staff review. Tags are not Shopify collection membership. Keep zero/incomplete variants unpurchasable. Preserve negative quantities and interpret them using tracking/policy. Prepare resumable media migration prioritizing visible storefront photos. Document temporary CDN dependencies; migration is not complete until independently stored and verified. Raw CSV and complete admin catalog remain server-side; anonymous bundles/responses must exclude hidden records, internal costs and raw imports.

## Status, visibility and deletion

Exactly **Active** and **Hidden**. New valid products default to Active. Imported active => Active; draft/unlisted/archived => Hidden. Original status remains internal metadata. Original export expected 47 Active +166 Hidden =213 total. Counts always derive from actual data.

Active products appear in catalog, category, search and direct routes. Purchasing also requires valid configuration, positive price and permissible stock. Exhausted tracked products remain visible with Out of Stock and disabled purchase. Staff may manually hide/show. Hidden products are staff-only, omitted from public listings/search/related items/sitemaps/direct URLs, and cannot be purchased. Deletion uses `deletedAt` and preserves historical references. No operational Draft or Archived statuses.

## Storefront

Homepage order: header, hero, shop by category, products, brand story, genuine customer reviews only when available, why choose us, footer. Reusable configuration-driven sections prepared for CMS management. Do not add Best Sellers, Featured Collections or New Arrivals.

Primary categories: Office Sets, Office Accessories, Crystal Stands. All products, category pages, details, working search/filtering using actual attributes, cart and wishlist. Product detail: gallery, name, price, actual options/variants, materials/dimensions/components when provided, quantity, stock, add to cart, wishlist, optional configured customization, defensible related products. Cart/wishlist survive refresh. Variants/personalization distinguish cart lines.

Supporting layouts: login/register/forgot/reset password, checkout, confirmation, account/profile, saved addresses, orders/details, tracking, returns/exchanges, about/contact/FAQ and privacy/terms/shipping/returns policies. Honest empty states for absent account/order data. Unapproved policy text must not appear as approved policy.

## Accounts and customization

Final authentication: email/password, Google, recovery, verification. **No phone login and no guest checkout**; account required to purchase, phone may be collected for delivery. Mark development layouts separately from production authentication. Google must not appear working without integration.

Per-product customization opt-in: engraved name, custom text/position, company logo upload, instructions; configurable available fields, limits, charges and preparation information. Preserve customization on cart and future order lines. Do not assume every imported product supports it. Excluded: gift wrapping, gift messages, B2B requests, corporate quotes.

## Staff and administration

Shared permission model intended for future backend enforcement:

| Role | Allowed | Restricted |
| --- | --- | --- |
| Super Admin | Commerce, technical integrations, security, full staff permissions | None within authorized project scope |
| Admin | Commerce operations, products, inventory, orders, customers, payments, shipping, returns, operational reports, CMS/design; limited staff management | Self-elevation to Super Admin and technical secrets |
| Editor | Add/edit product content, prices, stock, variants, attributes, media/categories, show/hide, soft-delete, permitted website text/media | Orders/customers, payments/reports, users/permissions, integrations/settings and design/layout |

First page: Products or a simple management landing. No revenue/sales/profit KPI dashboard. No discounts/coupons; preserve historical pricing privately. Operational reports stay in final scope without recreating analytics overview.

Current management UI: product table, search, status/category filters, images, prices/stock, add/edit forms, variants, visibility, soft-delete confirmation, validation/feedback, complete imported catalog for authorized staff, computed counts. Changes persist server-side and affect storefront on refresh/revalidation via a replaceable local adapter. Development-only role preview must be visibly labeled, disabled outside development, enforce permissions in handlers and UI, and never expose admin catalog anonymously. Audit actor, timestamp and relevant before/after values.

## CMS and later integrations

Prepare bilingual hero media/text, homepage content, navigation/footer, section visibility/order. Admin/Super Admin control design/layout; Editor edits permitted content/media.

Approved payments: cash on delivery, Visa/Mastercard, mobile wallets including Vodafone Cash, InstaPay, installments; configurable enable/disable. Unconfigured methods must not operate; never fake success.

Approved shipping: fixed or governorate/region prices, provider integrations, estimates, free-shipping thresholds, tracking, unsupported zones, returns/exchanges.

Egypt and EGP initially, structure allows international expansion. Later migrate customers/addresses, historical orders, collections, inventory locations, transactions/refunds, shipments/tracking, genuine reviews/site content where source exists. Do not assume passwords or saved cards transfer. These integrations must not block the UI milestone.

## Acceptance

Reconcile counts/statuses, rerun idempotency, hidden route/response exclusion, Active default, Editor permitted edits and restricted access, local persistence/audit, tracked exhaustion, working search/filters/cart/wishlist, Arabic/English directions, responsive layouts, TypeScript/lint/build. Use focused import/visibility/permission tests and real mobile/desktop browser inspection when available. Start the local dev server and provide a concise Arabic report with counts, URL/restart command, checks, preview limits and missing assets.
