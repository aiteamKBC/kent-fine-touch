# Kent Fine Touch — approved project brief

## Business and platform

Executive office desk sets, individual office accessories, crystal stands and clocks. Reference store: https://kentwnl.com/. Shopify is a migration source only. The final platform is independent: custom frontend/backend/database, customer accounts, administration, orders, inventory, payments, shipping and CMS.

The immediate milestone is a polished functional local frontend, actual CSV import and persistent product-management preview. No Shopify API, developer account, payment credentials, production database or GitHub remote is required. Use the existing checkout and do not inspect unrelated computer folders. Per the owner's subsequent organization instruction, preserve original logos in `assets/brand/` and the private original export in `migration/shopify/`, with no redundant root copies. Compare existing destinations before moving: identical duplicates may be removed, but differing files must never be overwritten or discarded. Keep the exact runtime logo copies in `frontend/public/brand/`.

## Foundation

React (Vite), TypeScript, reusable accessible UI, npm and a tracked lockfile for the interface in `frontend/`; Django (DRF) in `backend/` for every API, session, file, page and the Neon database (owner decision, 15 December 2026; the original Next.js app was removed on 16 December); local data in `database/`; importer and private canonical CSV in `migration/shopify/`; brand assets in `assets/brand/`; documentation in `documentation/`. Root scripts: dev, build, lint, typecheck, import:products. Windows commands use npm.cmd/npx.cmd.

Backend (owner decision, 6 December 2026): **Django + Django REST Framework** in `backend/`, owning the database and all APIs. The frontend is the React (Vite) app in `frontend/`, calling the Django API (owner decision 15 December 2026, Next.js removed on 16 December). Database: **Neon (PostgreSQL)** since 13 December 2026, selected with `DATABASE_URL`; the automated tests use a throwaway SQLite database. Media in **Supabase Storage** on the live site (`KENT_MEDIA_STORAGE=supabase`), on disk in development. No incomplete production service should block the UI milestone.

## Design and localization

Light Premium: white #FFFFFF, warm cream #F5F1EB, brand orange #F07820, charcoal #171717, subtle warm-gray borders. Spacious, refined, restrained accents; actual supplied logos, real photography, contain complete desk sets without cropping components. No fabricated reviews, certifications, sales figures or promises. Responsive phone/tablet/desktop layouts, keyboard focus, appropriate Arabic font and Latin support.

The customer storefront is Arabic-only and RTL, with Arabic navigation, forms and validation, and locale-aware EGP. Preserve independent Arabic and English fields, dictionaries and translation review for internal use. Generated translations require review and must not invent specifications. Staff language preferences are separate. Use logical CSS properties.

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

Final authentication: email/password, Google, recovery, verification. **No phone login.** Browsing is open to everyone. At checkout the sign-in page offers an account (email and password, or Google) or buying as a guest (owner decision, 17 December 2026, replacing the account-only rule of 8 December). Account holders see and manage their orders in their account from any device. Guests give an email, pay cash on delivery only, get a private link to follow the order (also emailed with the order number once the store's email account is set up), and cannot edit or cancel online; when they later confirm that email in an account (emailed code, or Google), their guest orders join it. While email is off, only Google confirms an email, so only a Google sign-in joins guest orders. Customers may edit or cancel an order until it ships; from shipping on, editing is disabled. No mobile-number login and no paid OTP. Mark development layouts separately from production authentication. Google must not appear working without integration.

Per-product customization opt-in: engraved name, custom text/position, company logo upload, instructions; configurable available fields, limits, charges and preparation information. Preserve customization on cart and future order lines. Do not assume every imported product supports it. Excluded: gift wrapping, gift messages, B2B requests, corporate quotes.

## Staff and administration

Shared permission model intended for future backend enforcement:

| Role | Allowed | Restricted |
| --- | --- | --- |
| Super Admin | Commerce, technical integrations, security, full staff permissions | None within authorized project scope |
| Admin | The sections a Super Admin grants each Admin (owner decision, 9 December 2026): orders (with changing order status and recording payment as separate grants), customers, products and collections, design and content, reports and sales history; every section by default | Staff management (not shown at all; owner decision, 8 December 2026), self-elevation to Super Admin and technical secrets |

Owner decision, 5 December 2026: the Editor role was removed. Only Super Admin and Admin exist, with the permissions above; product content work is done by Admin. Historical Editor audit entries are preserved unchanged.

First page: Products or a simple management landing. Admin › History (owner decision, 6 December 2026) shows transactions, customers and products sold, computed from real recorded orders only. No discounts/coupons; preserve historical pricing privately. Operational reports stay in final scope without recreating analytics overview.

Current management UI: product table, search, status/category filters, images, prices/stock, add/edit forms, variants, visibility, soft-delete confirmation, validation/feedback, complete imported catalog for authorized staff, computed counts. Changes persist server-side and affect storefront on refresh/revalidation via a replaceable local adapter. Development-only role preview must be visibly labeled, disabled outside development, enforce permissions in handlers and UI, and never expose admin catalog anonymously. Audit actor, timestamp and relevant before/after values.

## CMS and later integrations

Prepare bilingual hero media/text, homepage content, navigation/footer, section visibility/order. Admin/Super Admin control design/layout and content/media.

Approved payments: cash on delivery, Visa/Mastercard, mobile wallets including Vodafone Cash, InstaPay, installments; configurable enable/disable. Unconfigured methods must not operate; never fake success.

Shipping: the store charges no shipping fees and shows no shipping cost (owner decision, 9 December 2026). Delivery status tracking ("shipped", "delivered"), unsupported zones and returns/exchanges remain in scope.

Egypt and EGP initially, structure allows international expansion. Later migrate customers/addresses, historical orders, collections, inventory locations, transactions/refunds, shipments/tracking, genuine reviews/site content where source exists. Do not assume passwords or saved cards transfer. These integrations must not block the UI milestone.

## Acceptance

Reconcile counts/statuses, rerun idempotency, hidden route/response exclusion, Active default, Admin/Super Admin permitted edits and restricted access, local persistence/audit, tracked exhaustion, working search/filters/cart/wishlist, Arabic RTL storefront, responsive layouts, TypeScript/lint/build. Use focused import/visibility/permission tests and real mobile/desktop browser inspection when available. Start the local dev server and provide a concise Arabic report with counts, URL/restart command, checks, preview limits and missing assets.
