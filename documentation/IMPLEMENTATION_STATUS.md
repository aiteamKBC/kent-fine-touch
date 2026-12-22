# Implementation status — 5 December 2026

## Architecture now: React + Django — 16 December 2026

The Next.js app is retired and deleted (owner decision, 15 December 2026; `documentation/REACT_MIGRATION.md`). The React app was built in `web/` and then took over the folder name `frontend/`:

- **Interface:** `frontend/`, React 19 with Vite and React Router. It has no API, secret or server code. Each page loads its data from Django.
- **Server:** Django in `backend/` owns every API, with one table in `backend/kent/api_routes.py` and all addresses under `/api/...`.
  - Sign-in: its own signed cookies.
  - Permissions: a view that names none is closed.
  - Files: uploads and file addresses.
  - Pages: each page address answers with the build's `index.html` and that page's title, description, image and JSON-LD.
  - Search engines: `robots.txt` and the sitemap, with indexing switched off in code until launch.
- **Removed:** the Next server's private path into Django, meaning the service token, the identity headers and `/api/v1`.
- **Database:** Neon.
- **Product lists:** each Django process keeps the products in memory for the storefront and the dashboard, and reads them again only when a product or its stock changes. The raw Shopify rows are never loaded for a list, and the two large product replies are sent compressed.
- **Downloaded product photos:** in `database/media/`.
- **Live site:** OpenLiteSpeed serves the React build, plus Django with no Node process (`documentation/DEPLOY_OPENLITESPEED.md`).
- **Tests:**
  - The browser suite runs on its own Django on port 3100, which serves a fresh React build. It passes in full.
  - The Django tests call the API with cookies, as a browser does.
  - The TypeScript unit tests import `frontend/src/lib`.
- **Development:** `npm run dev` starts Django on port 8000 and the React app on port 3000.

The dated sections below record how each feature was built. Where they name Next.js routes, server components or server-side files under `frontend/src/`, they mean the deleted Next.js app: the same behavior now lives in the React app in `frontend/` for the interface and in Django for the data, checks and pages.

## Working locally

- React **19.3.1** (Next.js App Router until 16 December 2026, now Vite and React Router), TypeScript, Tailwind CSS **4.3.5**, npm workspaces and root lockfile. Per the owner's font preference, self-hosted **Tajawal** serves Arabic and Latin text throughout the storefront and administration, with local 400/500/700 font files and OFL license; original logo variants preserved in `assets/brand/` and original export preserved privately in `migration/shopify/`.
- The customer storefront is Arabic-only and RTL. Old English URLs redirect to the matching Arabic page with their query parameters. The staff language switch and stored bilingual content remain available, and public SEO advertises Arabic URLs only.
- Homepage in approved order: hero, categories, products, story, customer reviews (only when staff have uploaded visible genuine reviews), why choose us; header/footer. No prohibited merchandising sections, metrics or fabricated promises.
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
- Checkout (account or guest, see "Guest checkout"), confirmation empty state, tracking and return/exchange request layouts. No fake order/payment success.
- Contact form validates locally and explicitly does not deliver a message. Contact phone numbers were read from the reference store: https://kentwnl.com/.
- Policy pages reserve space for approved text and do not publish draft policy claims.
- Staff selection deliberately permits switching development roles. It is not production staff authentication and is disabled outside development. Restricted operations return 403 (Admin: full staff management and technical integrations); allowed but unimplemented operations show a pending-integration state, never fabricated data.
- Homepage section configuration and bilingual CMS types exist; a working CMS editing/publishing service is pending.

## Verification performed

- Seven focused automated tests passed: actual export reconciliation, stable identities, multiline/quoted UTF-8 CSV, image extraction, sanitization, visibility, permissions, tracked/untracked/continue stock behavior, positive-price purchase rules and Active defaults.
- Three additional media checkpoint regression tests passed for temporary Windows locks, preserving valid JSON and resuming after failure, and serialized concurrent saves. The current focused test suite totals ten passing tests; TypeScript checks also passed for the added migration code/tests.
- Five Playwright browser/integration tests passed in Chromium: anonymous/Hidden protection, Editor API restrictions, persistent price/stock/status changes and audit, tracked exhaustion, UI product creation, customization-distinct cart lines, import preserving editorial changes, search, variants, cart/wishlist refresh, language switching, mobile menu, mobile RTL/LTR overflow and dialog keyboard focus/Escape.
- Desktop 1440×1000 and mobile 390×844 screenshots were generated and visually inspected. Corrected logo selection, story-image overflow and dialog initial focus. Screenshots/traces are ignored under `test-results/`.
- TypeScript (application + importer/tests), ESLint and optimized production build passed. npm audit: no known vulnerabilities in installed dependencies.
- Separate production server check confirmed public pages return 200, private product API returns 401 anonymously, and development role-session creation returns 403. The production server is stopped after verification; the requested dev server remains available on port 3000.
- Browser checks create temporary local products and soft-delete them, preserving audit references. The non-deleted catalog remains 213 products. No imported product was edited by those checks.

## P0 hardening — 5 December 2026

- Updating a product without a status keeps its stored status; only new products default to Active. A Hidden product can no longer be published by an incomplete update.
- Storefront header and footer no longer link to administration; `/kent_admin` remains directly accessible. Corrupted Arabic accessibility labels were replaced, and admin/cart controls have specific action labels.
- Staff pages and `GET /api/admin/products` return an explicit `AdminProduct` DTO. Raw Shopify rows, costs and private migration columns stay server-side for every role; only minimal provenance (origin system, original status, import time) is sent. The staff admin page payload fell from about 6.4MB to 1.5MB.
- New audit entries (version 2) record action plus field-level changes, for example `variants[id].price`, instead of complete before/after records. Existing entries are preserved unchanged.
- Delete requests must contain exactly `{ id, action: "delete" }`; anything else returns 400, and an unknown ID 404. Soft-deleted products cannot be edited or deleted again (409) by any role until a restore workflow exists.
- Browser tests run on an isolated server and temporary fixture (`KENT_DATA_DIR`); see README.

## Roles and test isolation — 5 December 2026

- The Editor role was removed from the active authorization system. Roles are SUPER_ADMIN and ADMIN with unchanged permissions. Requests for an Editor session return 400; an existing Editor cookie verifies as signed out (no read, no write, no promotion). Historical Editor audit entries remain unchanged (21 in the local audit).
- Session tokens are signed and verified in `frontend/src/lib/session-token.ts`, unit-tested with a validly signed legacy Editor token. (Superseded: sessions are now Django's signed cookies, `backend/kent/browser_session.py`; that file no longer exists.)
- Test cleanup is restricted to the marked `.test-runtime/` directory through `tests/support/safe-fs.ts` (real-path checks, links unlinked, never followed). The test data location can no longer be redirected. Playwright output moved to `.test-runtime/playwright`.
- Verification: 23 unit tests and 11 isolated browser tests, TypeScript and ESLint passed; real data hashes, 213 products/250 variants, 47 Active/166 Hidden and 652 photos were unchanged.

## P1 storefront architecture and performance — 5 December 2026

- The single 1,742-line client storefront component was split into `frontend/src/components/store/` modules: persistent shell (client header, server footer, toast), shared cart/wishlist context, catalog, product card, server-rendered homepage, product details, cart, wishlist, supporting pages, routing allowlists and text.
- The catch-all route was replaced by real routes under `app/[locale]/` with server-side loaders: home (eight featured cards plus category counts/images), products/search/category (lightweight card DTOs without descriptions), product (one product plus up to four related cards), cart/wishlist (only the products they contain, via `GET /api/catalog/items?ids=`), and `[page]`/`[page]/[section]` for information/account/policy layouts with no product data. Hidden/deleted products are absent everywhere.
- Unnecessary trailing segments return 404 (for example `/ar/products/x`, `/ar/category/crystal/extra`, `/ar/about/x`, `/ar/account/settings`). URLs, cart/wishlist storage keys, search/filter/sort, product details, localization, the visual design and the Tajawal font are unchanged; homepage screenshots are pixel-identical to the pre-refactor captures.
- Parsed local JSON is cached by file modification time and size; saves invalidate it.
- Admin staff management: UI and API share one rule (`operationScope`). Admin opens it with limited scope (cannot grant Super Admin or manage technical secrets); technical integrations remain Super Admin only. Permissions are unchanged.
- The mobile administration drawer now follows the panel's own direction, fixing an overlap when the root `<html>` direction differed after a refresh.
- Measured (isolated production build, Chromium, median of five): homepage HTML 279KB → 44KB (gzip 49KB → 10KB), product page 281KB → 41KB, about 263KB → 15KB, all-products 337KB → 119KB; products embedded per page 47 → 8 (home), 5 (product), 0 (cart/about); server response time about 60–85ms → 6–20ms; client JavaScript 157KB → 145–148KB transferred.
- Verification: 24 unit tests and 16 isolated browser tests, ESLint, TypeScript (application and tools; Codex's in-progress `migration/localization` files excluded) and the production build passed; real data hashes, 213 products/250 variants, 47 Active/166 Hidden and 652 photos were unchanged.
- SEO/localization integration points for Codex: per-route server pages now exist under `frontend/src/app/[locale]/` for `generateMetadata`; `publicProductByHandle`, `catalogCards` and `allProducts` in `lib/data.ts` provide server snapshots. No SEO or localization files were modified. Verification: 14 unit tests, 9 isolated browser tests, TypeScript, ESLint and production build passed; real `database/local` hashes, the CSV hash and all 652 downloaded photos were unchanged by testing.
- After source-file organization: importing from the canonical CSV and all seven focused tests passed again. A read-only Chromium check loaded the logos on Arabic, English and administration pages; both served PNGs matched their original SHA-256 values. The public API still returned 47 products. No application code, layout or behavior changed in the organization commit.
- After the separate media continuation: all 652 Active image files were re-opened and their dimensions verified. The public API returned 47 products with zero remote gallery/variant photo URLs. In Chromium with Shopify CDN blocked, the main and last gallery images loaded for representative Office Sets, Office Accessories and Crystal Stands products.
- After switching to Tajawal: lint, TypeScript and the production build passed. Chromium's rendered-font inspection confirmed Tajawal on Arabic, English and administration pages at desktop (1440px) and mobile (390px) widths, without horizontal overflow or external font requests. Previous Noto font files/dependency were replaced with locally licensed Tajawal Arabic/Latin assets.

## Pending production scope

Updated 16 December 2026. Already built: Django on Neon, staff and customer sign-in (password, Google, email codes), orders with stock, uploads with checks, Supabase Storage, Paymob cards, reviews and the home video. Still open before launch:

- Deployment on Hostinger (OpenLiteSpeed, `documentation/DEPLOY_OPENLITESPEED.md`), with its own `backend/.env`, and `manage.py expire_paymob_checkouts` scheduled.
- A mail account for email codes (they stay off until `EMAIL_HOST` is set).
- Paymob: a sandbox card payment on the public test storefront before live mode. Wallets, InstaPay and installments are not set up; refunds and voids are reconciled by hand.
- Shipping integrations and tracking (the store has no shipping fees).
- Search-engine indexing stays off in code until the owner approves launch and the final domain.
- English translation review, and migration of further Shopify data only where real source data exists.

## Run

From the project root: `npm run dev` (Django on port 8000, the React app on port 3000). Store: http://127.0.0.1:3000/ar. Administration: http://127.0.0.1:3000/kent_admin.

## SEO/localization integration — 2026-12-05

The independent foundations are now connected to Claude's locale route architecture. See `SEO_LOCALIZATION_INTEGRATION.md` for the integration contract, launch lock, domain configuration and checks. Public metadata/canonical/hreflang and safe Product JSON-LD use existing visibility-filtered server loaders; dictionaries are connected to storefront interface labels without rewriting product values. Unapproved English stays out of public projections, with original Arabic fallback. All 47 translation proposals/specification decisions remain pending and source records are unchanged. Kent Fine Touch is the public brand; historical company/vendor information is preserved.

Indexing and structured offers remain hard-disabled pending explicit domain/launch approval. Sitemap is intentionally empty valid XML and robots disallows all; an unset production origin never becomes a guessed canonical domain. Full TypeScript (including the localization audit), lint, 82 unit/regression tests, 20 isolated browser tests and an isolated production build/smoke check passed. Protected CSV/catalog/proposal/media hashes and Git history were unchanged. No commit or push was made.

## Approved homepage design — 5 December 2026

- Implemented the owner-approved homepage design: dark header (original light logo, navigation with active state and keyboard-operable category menu, working search to `/search?q=`, account, wishlist, cart badge), dark hero using the approved design's own desk-set photograph (`frontend/public/home/hero-desk.webp`, cropped from the owner-supplied design image, always shown whole and uncropped with soft edges that blend into the dark band; no slider), category cards, a static office-sets strip (up to eight real office sets, highest price first, paged only by the visitor with arrow buttons or swipe, no autoplay at the owner's request for a calm experience; it ends with a "view more" card and button that open the office-sets category), story band, four-column "why" band, and dark footer (shop/information/customer-service columns, newsletter block, language selector). Styles live in `frontend/src/styles/storefront.css`, scoped to the storefront; administration is unchanged. Arabic RTL and English LTR mirror correctly at desktop, tablet and mobile widths.
- Prices remain EGP; Arabic now uses Latin digits as in the design (for example `13,500 ج.م.`).
- Deliberate differences from the reference, pending owner decisions: the hero photograph is the owner's design image at its supplied resolution (a higher-resolution original would render sharper on large screens); "مجموعات مميزة" (Featured Collections) is omitted because no collections exist and the brief excludes them; the product section is titled "منتجاتنا" rather than "منتجات مميزة" because nothing is curated; the "why" band uses verifiable copy instead of the design's material-quality, gifting and delivery claims; the newsletter states that it is not connected and sends nothing; only the WhatsApp link published on the reference store is shown (no verified Instagram/Facebook/X/YouTube accounts); the header keeps a wishlist icon (required feature) and moves the language switch to the footer and mobile menu; the announcement bar was removed; official category names are kept.
- Verification: 82 unit tests, 23 isolated browser tests (including new homepage tests), full TypeScript, ESLint and the isolated production build passed. Homepage HTML 52KB with 4 embedded products; homepage LCP about 212ms (was 244ms before the redesign). Real data hashes, 213 products/250 variants, 47 Active/166 Hidden and 652 photos were unchanged.
- Category pages (office sets, accessories, crystal) and the all-products page open sorted from the highest price by default, at the owner's request; visitors can still change the order. Search results keep their existing default order. Products without a price are always listed last.

## Collections management — 6 December 2026

- Admin › Products › Collections (a submenu under Products, not a new section) shows the three existing categories as visual cards: Office Sets, Office Accessories and Crystal Stands. No collection records are duplicated; a collection is its category.
- Each collection opens a management page with a responsive card grid (real image, name, lowest price, Active/Hidden status, position). Cards are dragged to any position with the mouse, by long press on touch screens, or with the keyboard (Space to pick up, arrows to move, Space to drop, Esc to cancel); surrounding cards slide into place (disabled under reduced motion). Arabic RTL and English LTR are supported. Save, Discard changes, a "Sort by price" helper, an unsaved-changes indicator, and a confirmation before leaving with unsaved changes (back link, sidebar and browser close).
- Persistence: `collections.json` in the data directory, keyed by stable product IDs, with a reorder audit trail. Shopify imports replace `imported.json` only, so manual orders survive re-imports. Saves are checked server-side (products:write, same origin, exact membership, and a stale-editor check).
- Storefront: a category page opens in its saved collection order (customers can still sort by price), and the homepage office-sets strip follows it. Collections without a saved order keep the previous default (highest price first). Products added after a save follow the saved ones, highest price first. Hidden and deleted products never appear to customers. The all-products page keeps highest price first.
- Super Admin and Admin can both manage collections (existing products:write permission; role permissions unchanged).
- Verified: 88 unit tests, 33 isolated browser tests (including drag, keyboard, touch, permissions, validation, concurrency and append behaviour), typecheck, lint and an isolated production build. No order was saved against the real data.

## Product media manager — 6 December 2026

- The product editor (create and edit) replaces the URL fields with a visual media manager: two sections, Product images (صور المنتج) and Dimension images (صور المقاسات), each a responsive grid of thumbnail cards. Upload from computer or phone by file picker (multiple files) or drag and drop onto a section; JPG, PNG and WebP; per-file progress, previews and clear Arabic/English errors with retry. Adding by HTTPS URL remains as a secondary option.
- Per image: drag to reorder (mouse, touch long press, keyboard), set as main image, move between sections without re-uploading, replace (keeps position, alt text and variant links), full-screen preview with keyboard navigation, alt text, remove. Bulk selection with move and delete. Uploads keep the order the files were chosen in. Arabic RTL, English LTR, desktop, tablet and mobile.
- Classification contract (`frontend/src/lib/media/images.ts`, `classification.ts`): each image may carry `kind: "product" | "dimensions"`. Resolution: staff choice, then the reviewed classifications already used by the product detail work (read only), then product. Only staff overrides are stored. The storefront's main image (cards, homepage strip, collection thumbnails) is the first product photo; a dimension image is used only when no product photo exists. See `documentation/MEDIA_CLASSIFICATION_CONTRACT.md` for the product detail page integration.
- Storage: uploads are independent of Shopify, stored through `lib/media/storage.ts` (local files under `<data>/uploads` now; an S3-compatible implementation plugs into the same interface). Content-addressed names prevent duplicates. Server-side checks: products:write permission and same origin; real file type from content; 10 MB limit; full decode; re-encoding strips camera and GPS metadata. Uploaded files are served by `/uploads/` only for visible products or staff. Files still referenced by any product record are never deleted; unused uploads are removed after a save, or after 24 hours unreferenced. Existing Shopify and downloaded `/media/` images and their references are unchanged.
- Verified in the isolated test runtime: upload validation and permissions, de-duplication, metadata removal, ordering, classification, replacement, bulk deletion, preview, persistence after reload and server restart, storefront display and cleanup. No Shopify migration was started.

## Django backend, phase 1 — 6 December 2026

- Owner decision: Django + Django REST Framework backend in `backend/`; React frontend (Next.js at the time, replaced by the React/Vite app: decided 15 December, finished 16 December 2026); SQLite in development, Neon PostgreSQL as the target (`DATABASE_URL`).
- Data model: catalog (products, variants, images with kind, collection orders, append-only audit) and commerce (customers, addresses, orders, order lines with a snapshot of what was sold, payments/refunds). Product and variant identities are preserved; fields not modelled yet are kept verbatim.
- `import_local_data` copies `imported.json`, `editorial.json` and `collections.json` into the database without modifying them (hashes verified), and is repeatable without duplicates. All 221 products round-trip identically, including Shopify provenance; 27 audit entries preserved (historical EDITOR entries unchanged).
- API v1 (service-token authenticated, staff permissions enforced): health, products (list, read, create/update/soft delete with validation and field-level audit), collections (reorder with membership and revision checks), audit. Private Shopify rows are never returned.
- Switched (6 December 2026): the storefront and administration now read and write products, collection orders and the audit history through the Django API (`frontend/src/lib/backend.ts`, ETag-revalidated cache). `editorial.json` and `collections.json` are no longer written; re-running `import_local_data` never overwrites database edits (`--sync-overrides` was used once at the switch-over). The media index (`media.json`) and uploaded files stay in the data directory. Development requires both servers: `npm.cmd run backend:dev` (port 8000) and the frontend dev server.
- New products copied from another product receive fresh variant IDs where they collide (variant IDs identify cart lines and are unique across products).
- Browser tests start their own Django backend (port 8100, SQLite inside `.test-runtime/data`) next to the isolated frontend. Result: 43 of 44 pass; `personalization.spec.ts` fails because the English product-name field was removed from the editor by the concurrent office-set editor work, not because of the backend.
- Owner decision: the "no sales dashboards" rule is lifted for Admin › History (transactions, customers, products sold), computed from real orders only.

## Customer accounts, checkout and orders — 6 December 2026

- Customers create an account (email and password; no phone login) and sign in; buying is also possible as a guest (see "Guest checkout"). Passwords are hashed by Django; five wrong attempts lock sign-in for 15 minutes; answers do not reveal whether an email has an account. Sessions are HttpOnly signed cookies checked by Django (since 16 December; before that by the Next.js server); mutations require the site's own origin. Email confirmation and password recovery now work with emailed codes (see "Email codes" below).
- Account: profile and password, saved addresses (default, edit, delete; Egyptian governorates), My orders with full details.
- Checkout required an account until 17 December (now optional, see "Guest checkout"). The backend prices every line from the database (variant price plus the product's personalization charge), checks visibility, completeness and stock under row locks, takes stock for tracked variants, assigns sequential order numbers (from 1001) and ignores a repeated submission. Payment: cash on delivery is the only enabled method; card, wallet, InstaPay and installments are shown as not available. No shipping rates are configured: orders state that the delivery cost is confirmed with the customer, and no amount is invented. Personalization (name, text, instructions, logo) is kept on the order line; logos are validated, cleaned and stored privately (staff only).
- Admin › Orders: status filters with counts, search (number, name, email, mobile), order drawer with customer, delivery, items and personalization, totals, timeline, internal notes; transitions pending → confirmed → preparing → shipped → delivered (and cancel/return, which return stock); recording a received payment. Admin › Customers: orders, items, total spent, last order and activity (active within 90 days), and per-customer purchases by product. Cancelled and returned orders are not counted. New permission `orders:write` (Super Admin and Admin).
- Verified: 16 backend tests, an end-to-end browser test of the full journey (registration at checkout, order, account, privacy, forged session, cross-site requests, staff confirmation and cancellation with stock return), and the full regression (45 of 46; the remaining failure is the English-name field removed by the concurrent office-set editor work).

## Admin › Sales history — 6 December 2026

- New section "سجل المبيعات / Sales history" (reports:read; the customers tab also needs customers:read). Period presets (7, 30, 90, 365 days, all time) and a custom range; summary cards (orders, items sold, sales, buying customers, average order). Every figure is computed from recorded orders; cancelled and returned orders are listed in transactions (struck through) and never counted.
- Products sold: units, orders, customers, sales, last sale, current tracked stock and how many days it lasts at the period's actual selling rate; category filter; sold-only by default with unsold products (slow sellers) on request; sort by items, sales, orders or customers.
- Customers: orders, items, spend, last order, active (bought within 90 days) and repeat badges, and the products each customer bought with quantities.
- Transactions: one line per product sold with date, order, customer, options, personalization, quantity, total and status; search.
- Excel export (UTF-8 CSV, formula-safe) of the current tab and filters.
- Backend: `GET /api/v1/history/{transactions,customers,products}`; frontend `/api/admin/history/{tab}[?format=csv]`.

## Staff accounts and Django Administration — 6 December 2026

- Real staff accounts (Django users with exactly one store role, SUPER_ADMIN or ADMIN; table `accounts_staffprofile`). The store administration signs in with username or email and password; HttpOnly signed session (8 hours); five wrong attempts lock sign-in for 15 minutes; deactivated accounts and role changes apply on the next request (the backend reads the role from the account, never from the browser). Audit entries now name the person (`staff:<username>`).
- Create or update an account: `npm.cmd run backend:createstaff -- --username NAME --email EMAIL --first-name NAME --role SUPER_ADMIN|ADMIN` (the password is asked for and never shown).
- Django Administration at `http://127.0.0.1:8000/kent-admin/` (path configurable with `KENT_ADMIN_PATH`), in Arabic, for Super Admins only: manage staff accounts (add, role, deactivate; deletion disabled to keep history), block or unblock customer accounts; products, collection orders, audit history and orders are view only, so every change still goes through the store administration's rules. Private Shopify rows are not shown.
- The admin sign-in page uses staff accounts. Local browser tests can still create development-only role preview sessions on localhost.

## New-order alerts and saved bags — 6 December 2026

- Admin: the Orders item shows a red badge with the number of orders awaiting review; the browser tab title shows the count; a message ("طلب جديد #…") appears when a new order arrives and an open Orders list reloads by itself. The count is checked every 30 seconds and immediately when the tab becomes visible again (`GET /api/v1/orders/summary`, orders:read).
- Signed-in customers' bag and wishlist are saved to their account (`commerce_savedbag`, `GET|PUT /api/v1/customers/me/bag`). On sign-in the device's bag and the account's bag are joined (same line: the larger quantity; wishlists united); every later change is saved; signing out clears the device copy while the account keeps it. Guests keep the device-only bag as before. Lines are validated (format, quantity 1–99, known personalization fields, 50 lines, 2 MB).


## Admin Home and dashboard tidy-up — 7 December 2026

- New first section "الرئيسية / Home" (staff with orders:read and reports:read, i.e. Super Admin and Admin): greeting by name, cards for orders awaiting review (opens Orders filtered to pending), sales today and this month (Sales history rules: cancelled and returned orders not counted), and active products with fewer than 5 tracked units; the latest 5 orders (each opens its order), low-stock list (opens the product editor) and this month's best sellers. No new backend endpoints. `/kent_admin?section=products` (or orders, customers, history, collections) opens a section directly.
- Top bar: staff name, role, initial and a sign-out button; the duplicated section title was removed. Every sidebar item has an icon. Products table: no translation note, variant count or "tracked" label per row; the count reads "48 من 214".

## Sign in with Google — 7 December 2026

- Built, waiting for credentials. "Continue with Google" appears on the sign-in and create-account pages only when the Django backend has `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register `<site origin>/api/account/google/callback` as the redirect URI in Google Cloud.
- Flow: OpenID Connect authorization code with PKCE, state and nonce. The storefront server redirects; Django exchanges the code directly with Google over TLS and checks issuer, audience, expiry, nonce and `email_verified`. No new dependencies.
- Every account has a password. A first Google sign-in with no linked account ends in a password step (`/ar/register?google=complete`, signed pending identity valid for 15 minutes). Accounts with an unverified email are joined to Google only after that step, which replaces the password and marks the email verified. A linked Google account (`Customer.google_sub`, migration `0005`) then signs straight in.
- No Shopify customers exist in the database and none are imported; every customer starts fresh.
- Tests: `commerce.tests.GoogleSignInTests` (backend, Google mocked) and `tests/google-sign-in.spec.ts` (browser, isolated runtime).

## Sign-in and registration pages — 17 December 2026

From the owner's mockup:
- Both pages: a light wall with leaf shadows (`frontend/public/brand/login-office.webp`, made from the mockup) fills the page; the form stands in the middle with no card or logo. Title and a one-line lead, white rounded fields, a brown pill button with an arrow, then «أو», "المتابعة بحساب Google" and "المتابعة كزائر بدون حساب", then the link to the other page.
- Sign-in: "أهلًا بعودتك". Registration: "إنشاء حساب"; to fit one screen, password and mobile share a row and Google and guest sit side by side (stacked on phones).
- Short screens (under 760 px tall, e.g. 1366×768 laptops) tighten the spacing so neither page scrolls; checked from 1366×657 to 2048×936. Phones scroll as usual.
- The floating WhatsApp button is hidden on phones (up to 640 px) on form pages: sign-in, registration, email codes, password reset and checkout. The footer still has WhatsApp. It stays everywhere else, and on all pages on wider screens.

## Guest checkout — 17 December 2026

Owner decision: an account is optional. This replaces "Account required to buy" below for checkout only; everything else there still applies to account holders.
- Signed out, `/ar/checkout` still goes to `/ar/login?next=checkout`. That page (sign-in) now also has "المتابعة كزائر بدون حساب", which opens `/ar/checkout?guest=1`. The checkout shows "تشتري كزائر" with a sign-in link.
- Guests enter the delivery details and an email. Payment is cash on delivery only; the card option shows "متاح عند الشراء بحساب" when Paymob is on. No saved addresses.
- `POST /api/checkout/guest` (5 an hour per address since 20 December; 10 before) creates the order with no account: `contact.guest` true, the email in `contact.email`, and `Order.access_key` holding the SHA-256 of a key derived from the order (`guest_key_for`), so a repeated submission gives the same link.
- The confirmation page is `/ar/order-confirmation?number=N&key=K`; it works on any device without signing in (`GET /api/orders/guest/<n>?key=`), sends no referrer, and offers "إنشاء حساب". A wrong key shows "not found".
- Cash-on-delivery orders (guest and account) get a confirmation email with the order number and link (`commerce/order_email.py`). It only sends once a mail server (`EMAIL_HOST`) is configured; until then the order is placed and the failure is not shown to the buyer.
- Guests cannot edit or cancel online; they contact customer service. When someone verifies the same email in an account (emailed code or Google), their guest orders join that account (`claim_guest_orders`).
- The email carries the order number (رقم الطلب). There is no courier tracking number yet; one would need a field staff fill in when shipping.
- Review fixes (17 December): the guest link keeps working after the order joins an account; guest orders placed later with an account's confirmed email join at the next password sign-in too; the confirmation email for account orders links to `/order-confirmation?number=N` (the old `/account/orders/N` link was a 404); 11 guest orders in an hour from one address get their own message ("حاول بعد ساعة") instead of the 15-minute sign-in one.
- Known limits: anyone can place a cash-on-delivery order with any email, which holds stock until staff confirm or cancel it, as with any COD store; since 20 December one buyer may have at most 3 orders waiting for review (see "Full review fixes"). The confirmation email is sent during the request (up to 15 s when the mail server is slow).
- While email is off (no `EMAIL_HOST`, codes off), the guest pages promise no email: the checkout says the email is for reaching the buyer, and the confirmation page asks the guest to bookmark or copy its link (`emailOn` in `GET /api/checkout/options` and the guest order reply).
- Admin › Orders marks guest orders with a "زائر" badge (list, customer card and order window), and the order history names the actor "زائر".
- Tests: `commerce.test_guest_checkout`, `web.tests.SignedInRedirectTests`, `tests/guest-checkout.spec.ts` (including the staff badge).

## Account required to buy — 8 December 2026 (checkout part replaced on 17 December)

Owner decision, like the big online stores: browsing needs no account; buying does. This replaces the guest checkout of 7 December, which was removed (Django `checkout/guest`, `orders/track`, `orders/device`; the storefront's device order list, order lookup by mobile and per-visitor limits).
- `/ar/checkout` and `POST /api/checkout` send signed-out visitors to sign in (`/ar/login?next=checkout`; 401 from the API). Customers register or sign in with email and password (or Google once configured), then return to checkout.
- "طلباتي" in the header and mobile menu opens `/ar/account/orders`; `/ar/tracking` (footer "تتبع الطلب") redirects there. Signed out, both go to sign-in and come back to the orders. Orders are in the account, so any device works after signing in.
- Customers may edit (delivery address and mobile, products) or cancel an order until it ships: statuses pending, confirmed and preparing, for unpaid cash-on-delivery store orders. From shipped on, only staff change the order. Stock is adjusted and returned as before.
- Orders placed as guests on 7–8 December stay in the database and in Admin › Orders; their guest customer records have no sign-in. `Order.access_key` (migration `0006`) is used again since 17 December for the guest order link (see "Guest checkout").
- Tests: `commerce.tests.CustomerOrderTests` (editing while preparing, locked once shipped or paid); `tests/orders.spec.ts` checks the sign-in redirects.

## Deleting a customer — 8 December 2026

Owner decision: customer accounts exist independently of their orders and are never deleted automatically (cancelling orders never deletes or disables an account). Every registered customer appears in Admin › Customers at once, with or without orders.
- Only the Super Admin (new permission `customers:delete`, in both permission files) sees a delete (trash) button at the end of each customer's row in Admin › Customers; it opens an explicit confirmation window (Escape or "رجوع" cancels). Admin gets 403 from both the storefront server (`POST /api/admin/customers/[id]`) and Django (`POST /api/v1/customers/<id>/delete`, `{"confirm": true}`).
- Deleting removes the account, its saved addresses and saved bag; the old session stops working and the email can register again. Orders, items, payments, events and sales figures stay: each order keeps its own buyer details (contact) and delivery address and only loses the account link. Sales history's per-customer tab no longer groups those orders under a customer.
- Every deletion is recorded in the audit log (`AuditEntry`, entity `customer`, action `delete`: role, actor, time, the customer's name, email and mobile, and their order numbers). Migration `catalog 0003` only adds the entity choice (no database change).
- Tests: `commerce.tests.CustomerDeletionTests`, `tests/customer-delete.spec.ts`, `tests/roles.test.ts`.

## Deleting an order — 8 December 2026

Root cause of "a deleted order still counts in sales": the earlier delete only added a `staff_deleted` event and hid the order. The order kept its status (e.g. pending), so it still counted as a sale, kept its stock reserved and could still be edited by the customer, and Admin could delete as well.
- Only the Super Admin (new permission `orders:delete`, in both permission files) sees "Delete" on an order row, and only for orders that have not shipped. Admin gets 403 from both the storefront server (`POST /api/admin/orders/[number]`, `action: "delete"`) and Django (`POST /api/v1/orders/<number>/delete`, `{"confirm": true}`). Shipped, delivered and returned orders are refused with 409 `not_deletable`.
- Deleting an open order (pending, confirmed, preparing) cancels it through the normal status change, in one transaction: stock is released exactly once (a cancelled order has no further transitions, and a repeated delete changes nothing), it stops counting in sales figures and the dashboard, payments and refunds stay as recorded, the customer account stays, and the order's events keep the cancellation and the `staff_deleted` entry (role, actor, time). The order leaves the Admin orders list and its counts.
- Customers: the order's badge reads "ملغي من المتجر" (`cancelledBy: "store"` in the customer order data; `"customer"` when they cancelled it themselves). No cancellation date is shown (owner decision). Editing and cancelling are refused (409 `order_locked`) from any device; a customer's own orders can still be edited and cancelled from any device signed in to the same account (`tests/cross-device-order.spec.ts`).
- Any cancelled order in My orders is shown as a quiet record (owner-approved design): a beige badge and grey total; inside, one beige note ("ألغى المتجر هذا الطلب." or "ألغيت هذا الطلب."; no "nothing will be charged" line, since payment is only ever on delivery) with an "اطلب المنتجات مرة أخرى" button that puts the products still sold and in stock, with their personalization, back in the bag and opens it; the items; and the delivery address on one line. No payment line or totals box (payment is cash on delivery only, after the customer inspects the set). A cancelled order also has a "حذف" button on its card header, usable without opening the card (with a confirmation under the card): it disappears from the customer's list and detail on every device (`action: "hide"` on `POST customers/me/orders/<number>`, only for cancelled orders, else 409), while the store keeps the order, its sales record and its history (event `customer_hidden`, kept in the database but not shown in the Admin timeline: owner decision). Test: `commerce.tests.StaffTests.test_customers_remove_only_cancelled_orders_from_their_list`, `tests/orders.spec.ts`. Order cards in My orders show each item's product photo (a placeholder when the product has none or is no longer sold).
- Repair of earlier deletions: `python manage.py repair_deleted_orders` reports orders that were hidden but left open; `--apply` cancels them as above (as the Super Admin who deleted them). Run on the local database: #1003 was cancelled and its stock released once (14 → 15); #1001 and #1002 were already cancelled. A second run changes nothing.
- Tests: `commerce.tests.StaffTests` (Super Admin only, cancel and stock once, shipped/delivered/returned refused, payments kept, sales figures, customer locked, repair command), `tests/orders.spec.ts` (Admin vs Super Admin in the browser, stock, sales, the customer's view and a second device), `tests/roles.test.ts`.

## No shipping fees — 9 December 2026

Owner decision, replacing the shipping rule of 8 December: the store charges no shipping and shows no shipping anywhere. An order's total is its products plus personalization.
- Django: orders no longer carry `shipping` or `freeShipping`; checkout options no longer report shipping; `ships_free` and `FREE_SHIPPING_CATEGORY` are gone. The `Order.shipping` column stays in the database, always 0 and unused, so no migration touches existing orders (none had a shipping amount).
- Storefront: no shipping row or note in the bag, checkout, My orders or the order editor. The checkout tells the customer that the store will call to confirm the order before preparing it.
- Admin › Orders: no shipping line in the order view.
- The shipping policy page is removed: the policies page lists privacy, terms and returns, and `/policies/shipping` returns 404.
- Unchanged: the "shipped" order status ("تم الشحن") is a delivery step.
- Tests: `commerce.tests` (orders carry no `shipping`), `tests/orders.spec.ts`.

## Checkout redesign — 9 December 2026

The owner approved a light, single-sheet checkout (the third mockup):
- Top row: the title, a one-line lead and a progress strip (Bag → Checkout → Confirmation).
- One white sheet. The form side has three numbered blocks (delivery address, payment, notes); the order summary sits on a soft tint beside it.
- Delivery: the chosen saved address appears as one card (with a "Default address" chip). "Change" lists the saved addresses; "Another address" opens the address form and the save-address option.
- Payment: when only one method is on, it is shown as a fact with a short explanation ("تسدّد قيمة الطلب نقدًا عند استلامه."); radios appear only when there are several.
- Notes: hidden behind "Add a note"; the field name and limit are unchanged.
- Summary: items with larger images, a products line, the total, the bronze confirm button and short assurances (no payment before delivery for cash on delivery; change or cancel before shipping; a confirmation call).
- Phones: one column; the total and confirm button stay fixed at the bottom of the screen. The floating WhatsApp button is hidden on phones here (see "Sign-in and registration pages").
- Submission, validation, the idempotency key and error handling are unchanged.
- Order confirmation, in the same style: the progress strip on its last step; a thank-you header with the order number; "What happens next?" in three steps (order received with its date, preparing, delivery, with cash payment on delivery for cash orders); the items and totals; delivery address, payment method and the customer's notes; "View my orders" and "Continue shopping" under the sheet. By the owner's decision it mentions no confirmation call and no "not paid yet" status.
- Tests: `tests/orders.spec.ts`.

## Simultaneous checkouts on SQLite — 10 December 2026

- Problem: SQLite allows one writer at a time, and Django began transactions as DEFERRED. A checkout reads (stock, repeated submission) before writing, so when two customers checked out at the same moment the second could fail at once with "database is locked", even for different products. Reproduced by `tests/concurrent-checkout.spec.ts` (8 simultaneous checkouts) with the setting off.
- Fix (`backend/kent/settings.py`, SQLite only): `transaction_mode: IMMEDIATE` and a 20-second timeout. Each write transaction takes its turn when it starts, so simultaneous checkouts, cancellations and staff changes queue instead of failing. The test passes repeatedly; stock goes down once per order. PostgreSQL locks rows instead and ignores this setting.

## Operational reports removed from the dashboard — 12 December 2026

The "التقارير التشغيلية / Operational reports" sidebar item only ever showed a "waiting for the server" placeholder. At the owner's request it is removed: the `reports` operation is gone from `frontend/src/lib/permissions.ts`, so the item, its placeholder and `/api/admin/reports` no longer exist. The `reports:read` permission and the "التقارير وسجل المبيعات" grant stay, because Sales history and Home use them. Operational reports remain possible later scope.

"التكاملات التقنية / Technical integrations" (a Super Admin placeholder, shown locked to Admins) is removed the same way: the `technical` operation is gone, so neither the sidebar item nor `/api/admin/technical` exists. The `technical:write` permission stays on the Super Admin role for when payment, Google sign-in, email or shipping integrations are connected.

## Admin orders screen: reference polish — 12 December 2026

The orders list follows the approved reference more closely, with styles scoped to `admin-orders.module.css` only: softer shadowed summary cards with larger icon tiles and counts, a shadowed board, burnt-orange active tab and count, the archived filter as a separate tinted pill, accent order numbers, avatar/photo/pin placed after their text, an outlined archive button, and an info icon on the footer guidance. No data, behaviour or permissions changed; the auto-update pill stays removed at the owner's request.

## Admin order window redesign — 12 December 2026

The order window is 780px wide and taller. Its header shows the number and status, the date without seconds, the item count and the payment method (with "مدفوع" or "مسترد" once recorded), and the total on the other side. A progress strip (received, confirmed, preparing, shipped, delivered) sits under the header for open and delivered orders, each step with the time it was reached from the timeline. Two columns follow: products with photos and the total (the products subtotal shows only with a personalization charge), and the timeline newest first; then the customer (with "عرض صفحة العميل") and delivery with the customer's notes. The footer keeps the internal note, puts cancel and return as quiet red links, and shows the next step (or "تسجيل استلام المبلغ") as the main bronze button, with "أرشفة" for delivered and returned orders (Super Admin). On phones the columns stack and the list keeps the customer and actions columns.

## Admin orders screen redesign — 10 December 2026

The admin Orders screen now opens with four summary cards (awaiting review, in progress, on the way, delivered) taken from the existing status counts. Status filters are underline tabs inside one board, with the archive at the end and the search beneath. Each row shows the order number with "Today · time" or the date, a "New" tag on orders awaiting review, the customer with an initial, the first product with its photo (no "Default Title"), the destination, the total with the payment method or payment state, and the status. A quick button moves an order one step forward (confirm, start preparing, shipped, delivered) with the same version check as the order window; cancelling and returns stay in the window. Archive, restore and delete keep their permissions; delete is an icon button with the same label. Rows open the order window.

## Dashboard top bar: account menu — 10 December 2026

The admin top bar now holds three controls: the language button and the order alerts bell (both small framed buttons), then, after a thin rule, one account card (initial, name, role, chevron). The card opens a short menu with "تغيير كلمة المرور" and "تسجيل الخروج"; it closes on Escape or a click outside and returns focus to the card. On phones the card shows only the initial. Component: `frontend/src/components/admin-account-menu.tsx`.

## My orders keeps clear of the WhatsApp button — 10 December 2026

From 1000px wide, the My orders page keeps a side gutter wide enough for the floating WhatsApp button, so it no longer covers "إلغاء الطلب" or the order cards. Below that, the page gets bottom room so the last order's actions clear the button. On phones the button still floats over content while scrolling, as it does elsewhere in the store.

## My orders: products, progress, then details — 10 December 2026

- Implements the approved mockup, keeping the account side menu (as on profile and addresses). Each order row shows the first product's photo, the number, the date and the piece count, the status and the total.
- My orders refreshes its list every 10 seconds while visible and at once when the customer returns to the tab, so a status set by staff shows without a reload (`tests/my-orders-live.spec.ts`).
- An open order reads top to bottom: the products with a totals bar, a progress strip (received → confirmed → preparing → shipped → delivered; not shown for cancelled or returned orders), the delivery card beside the payment and notes cards, then "تعديل العنوان", "تعديل المنتجات" and "إلغاء الطلب" (still only when the server allows them).

## Staff stay signed in across backend restarts — 10 December 2026

- Cause: without `DJANGO_SECRET_KEY`, local development made a new Django secret key each time the backend started, and the dev server restarts on every code change. Staff sessions are signed with that key, so each restart signed every staff member out: the next page load of the dashboard showed the sign-in page.
- Fix: local development now keeps one key in the ignored `database/local/.django-secret` (created on first start, like `.service-token`). Isolated test servers still use a key for the run and never write to `database/local`. Production still requires `DJANGO_SECRET_KEY`.
- The 8-hour staff session now counts from the last use of the dashboard: activity (a click, a key, returning to the tab) renews it through `POST /api/staff/session`, at most every 5 minutes. The renewal checks the account with the backend first, so a changed password, a deactivated account or an expired cookie is never extended. Checked by `tests/staff-session.spec.ts`.
- On phones 360px wide or less the dashboard header hides the staff name (the avatar stays) and uses a smaller order-alerts bell, so every control fits the bar.

## Archiving finished orders — 10 December 2026

- Delivered and returned orders cannot be deleted (they are real sales and stock movements). In the staff orders list they now get "أرشفة" instead: the order leaves the active list and goes to a new "المؤرشفة" filter, where "إرجاع" brings it back.
- Archiving only records an event (`staff_archived` / `staff_restored`) in the order's history. Status, payments, stock, sales figures and the customer's own order page do not change.
- Same right as deleting (`orders:delete`, Super Admin). The server refuses archiving an open or shipped order (409 `not_archivable`).
- Checked by `commerce.tests` (archive, restore, refusals, counts) and `tests/order-archive.spec.ts` (the buttons, the filter and the restore in the browser).

## Account pages and header highlight — 9 December 2026

- Profile and saved addresses now share the My orders layout: the account menu card with icons on the right, a page heading with a short lead, and each form in a compact warm white card: a header with an icon and a one-line hint, fields in two columns, and a tinted footer bar holding the action (bronze save, outlined secondary). Inputs, labels and focus rings share one calmer style across the account pages. "إضافة عنوان" sits beside the addresses heading.
- The account menu is labelled "حسابي" on every account tab.
- The storefront header marks the page the customer is on: "حسابي", "طلباتي" or the cart icon is highlighted in orange.

## My orders redesign — 9 December 2026

- Layout: the account menu (identity, profile, saved addresses, My orders, sign out, with outline icons and a warm highlight on the current page) beside a wider orders column, up to about 1260px; on narrow screens the menu becomes a row of tabs above the orders. Heading "طلباتي" with "تابع حالة طلباتك واستعرض تفاصيلها.".
- Each order card: an icon, the order number with its date and time, the status pill (same status mapping, including "ملغي من المتجر"), and the total with "إجمالي الطلب" when open or "عرض التفاصيل" when closed. The card stays a native disclosure (keyboard and expanded state from the browser).
- Open order: the products (original photo shown whole, name, options, personalization, quantity, line amount), then the delivery address with the customer's notes beside "الدفع وملخص الطلب" (payment method, products, personalization when present, total). Cancelled orders stay a record: products and the address on one line.
- Actions under the details, only when the server allows them (`selfService`): "تعديل المنتجات" (bronze), "تعديل عنوان التوصيل والموبايل" (outlined) and "إلغاء الطلب" (quiet red text). Forms, confirmation, errors and refresh after a change are unchanged. By the owner's decision there is no "edit before shipping" helper text and no "not paid yet" wording.
- The page keeps the single watermark pair of the storefront page; the English storefront is retired, so only Arabic applies.
- Tests: `tests/orders.spec.ts` (card width limit raised for the wider column), `tests/cross-device-order.spec.ts`.

## New-order sound and notifications — 9 December 2026

- The dashboard checks for new orders every 10 seconds (was 30), also while its tab is in the background (browsers may slow background checks to about once a minute), and at once when the tab is shown again.
- A bell in the top bar (staff who can see orders) opens "تنبيهات الطلبات": the alert sound (a short two-note chime made with the Web Audio API, no audio file; on by default; on/off kept in this browser) with "تجربة الصوت", and "إشعارات المتصفح", also an on/off switch kept in this browser (turning it on the first time asks the browser for permission; if the browser blocks notifications, the switch is disabled with a note). A green dot on the bell shows that an alert is on.
- A new order shows the message "طلب جديد #…" with "فتح الطلب", which opens that order; the chime plays; and, when the dashboard is not in front of the staff member and notifications are allowed, a system notification appears (clicking it brings the dashboard forward with the order open).
- With several dashboard tabs open, only one plays the sound and shows the notification.
- Limits: nothing reaches a closed browser; browsers keep sound silent until the dashboard has been clicked once.
- Tests: `tests/bag-alerts.spec.ts`.
- Personalization is free on every product (owner decision). Django ignores any charge stored on a product (`customization_charge` is 0 on new and edited order lines; past orders keep what they recorded); the storefront prices products without it and the personalization box says "التخصيص مجاني"; the Admin product editor no longer has the "رسوم إضافية" field. Stored charges in product data are left in place but unused.
- The order confirmation page no longer shows the "سنتواصل معك…" note (owner decision).

## Contact us form and Admin › Messages — 13 December 2026

- "تواصل معنا" is in the store header (desktop and mobile menu).
- The Contact us page shows the channels (WhatsApp, phone, email, Instagram, Facebook) as a short list beside a form: name, email, mobile, country and message, all required.
- Sent messages are stored (`commerce.ContactMessage`, migration `0009_contact_messages`) and appear in Admin › Messages, with an unread badge in the sidebar. Staff can open WhatsApp, call or email the sender, mark a message read or unread, and delete it.
- Access follows the Customers section (`customers:read`); no new permission.
- Limits: the same email or number 3 times in 10 minutes, 60 messages an hour in total; a hidden field drops bots.
- **Neon:** migration `0009` must be applied before the form works on the development server.
- Tests: `commerce.test_messages` (5) and `tests/contact-messages.spec.ts`.

## Customer messages and live Admin orders — 8 December 2026

Owner decisions:
- Messages to customers in their account (order cancelled or updated, order removed, profile and address saved, and errors after an action) appear as a small popup near the top of the page that closes by itself (2.5 s; errors 5 s). There are no full-width banners. Errors next to an open form (sign-in, the order edit form, checkout) stay beside the form.
- Admin labels a cancelled order with who cancelled it: "ملغي بواسطة العميل" or "ملغي بواسطة المتجر". These labels appear in the orders list, the order panel, the customer window and Home. Django now sends `cancelledBy` in staff order data too.
- Admin › Orders reloads by itself every 5 seconds while the tab is visible, and as soon as the staff member returns to the tab. An open order panel follows the newer version. The "تحديث" button was removed. Admin Home reloads every 10 seconds.

Tests:
- `commerce.tests.StaffTests.test_a_customer_cancelling_twice_is_harmless_and_marked_as_theirs`
- `tests/cross-device-order.spec.ts`: the open Admin list shows "ملغي بواسطة العميل" without a reload.
- `tests/orders.spec.ts`: the cancellation popup, and no refresh button.

## Wishlist removed — 8 December 2026

Owner decision: the storefront has no wishlist.
- Removed: the header heart, the heart on product cards, and the heart on all three product page layouts (standard, office set, accessory). `/ar/wishlist` and `/en/wishlist` now redirect to the products page.
- Kept so no data is lost: the saved-bag API still stores each account's earlier `wishlist` (Django `SavedBag.wishlist`), and the store context still carries it, but nothing shows it.
- Codex's SEO files (`lib/seo/robots.ts`, `lib/seo/route-metadata.ts`, `tests/seo-localization.spec.ts`) still list `/ar/wishlist` as a private noindex page. They were left for Codex to update.
- Tests: `tests/p1.spec.ts` (no wishlist, old links redirect), `tests/accessory-details.spec.ts`, `tests/office-set-design.spec.ts`, `tests/bag-alerts.spec.ts`, `tests/preview.spec.ts`.

## Admin sections and one set of staff rules — 9 December 2026

Owner decision: a Super Admin chooses which administration sections each Admin sees, from either Admin › Staff or Django Administration, and both doors follow the same rules.
- Sections (`kent.permissions.SECTIONS`, mirrored in `frontend/src/lib/permissions.ts`; a unit test checks they match): Orders, Change order status, Record payment received, Customers, Products and collections, Design and content, Reports and sales history. The two order actions bring Orders with them. Every section together is exactly the former Admin set. Super Admins always have everything.
- Storage: `StaffProfile.sections` and `StaffInvitation.sections` (migration `accounts/0004`, additive). `null` means every section, so existing Admins and accounts made by `create_staff` keep full access.
- Enforcement: the backend computes each request's permissions from the account (`ServicePrincipal.staff_permissions`); `staff/login` and `staff/me` return them; the frontend uses them (`staffAccess()`) for both API routes and the sidebar. Sections not granted are hidden, not locked; an Admin with none sees a notice to ask a Super Admin.
- Admin › Staff: section checkboxes when inviting an Admin and when managing one ("الدور والأقسام"); the team list and pending invitations show each Admin's sections.
- Django Administration: adding a staff member is one step (email as username, name, password, role, sections); the change page has role and sections; a "فك قفل الدخول" action; password changes clear the lock. Email and username must not match another account's username or email; an email with a pending invitation is refused.
- One set of rules (`accounts/rules.py`) for both doors: nobody changes their own role or deactivates themselves, at least one active Super Admin, every change in the audit history (`via: "django-admin"` for changes made there).
- One sign-in check (`accounts.api.attempt_login`, used by `accounts.backends.StaffBackend` for Django Administration): the same five-attempt lock counted across both doors; a locked account signs in at neither.
- Tests: `accounts.tests` (SectionAccessTests, DjangoAdministrationStaffTests), `tests/roles.test.ts`, `tests/staff-management.spec.ts`, `tests/staff.spec.ts`.

## Staff management and invitations — 8 December 2026

Owner decisions:
- Sign-in hardening (9 December 2026): failed attempts are counted in the database (`F("failed_logins") + 1`), so attempts sent at the same time all count toward the five-attempt lock; an unknown name is checked against a hash computed once, so it takes about as long as a wrong password.
- Staff management belongs to the Super Admin only. Admins do not see the section at all: it is not even a locked menu item, and `?section=staff` and the API refuse them. The permission `staff:limited` was removed from both permission files.
- New staff join through an invitation link. It has no expiry, works once, and a Super Admin can cancel it at any time. An invitation can be for Admin or Super Admin.

Admin › إدارة الموظفين:
- The team table shows name, email, role, status (نشط, موقوف, مقفل مؤقتًا) and last sign-in. One's own row is marked «أنت» and has no actions.
- "دعوة موظف" takes an email and a role and creates a link to copy and send, on WhatsApp for example. Pending invitations are listed with "نسخ الرابط" and "إلغاء الدعوة".
- "إدارة" on a staff member offers:
  - change the role;
  - set a new password, which ends that person's open sessions;
  - unlock after 5 wrong passwords;
  - deactivate (with a confirmation) or reactivate.
  - delete for good (owner decision, 20 December; with a confirmation). Not one's own account, and never the last active Super Admin. The person is signed out at once; the history keeps their name and changes, since every entry stores them as text. To bring someone back, send a new invitation. Django Administration still offers no delete; deleting is done from Admin › Staff.
  - Edit profile (owner decision, 20 December): every staff member opens "تعديل الملف الشخصي" from the account menu in the top bar and changes their own first and last name (`POST /api/staff/profile`, written to the history as `profile_changed`); the same dialog links to "Change password".
  - The dashboard greets staff by first name only. A name box holding an email is refused when an invitation is accepted, and a name part that holds an email is never shown (one invited account had its email filled into the last-name box).
- The list updates by itself, for example when an invitation is accepted. Messages appear as a small popup at the top.
- On narrow screens the table becomes stacked cards.

The invitation page (`/kent_admin/invite/{token}`, noindex, no referrer):
- shows the role and who sent the invitation, with the email filled in and locked;
- asks for a first name, an optional last name, and a password with confirmation;
- on success, creates the account and signs it in;
- for a used, cancelled or invalid link, shows a clear page instead.

Each staff member can change their own password from the header ("كلمة المرور", an icon on narrow screens). That browser stays signed in, and other sessions end.

Guards (Django):
- Nobody can change their own role, deactivate themselves or reset their own password through management.
- There is always at least one active Super Admin.
- An email that already has an account, or a pending invitation, cannot be invited again.
- Every change is written to the audit history (entity `staff`). Passwords are never recorded.

Security:
- The invitation link is an HMAC of a stored random value with the server secret, so the database alone cannot produce a working link.
- Staff session cookies now carry Django's session key, which changes with the password. A password change or reset ends the other sessions. Older cookies are refused, so staff sign in once again.

Migrations: `accounts.0003_staffinvitation` and `catalog.0006_audit_staff_entity` (no-op choices). Both are additive and were applied to the local database. The Django Administration lists invitations read only.

Tests:
- `accounts.tests` (10 tests)
- `tests/staff-management.spec.ts`
- `tests/staff.spec.ts`
- `tests/roles.spec.ts`
- `tests/p1.spec.ts`
- `tests/roles.test.ts`

## Admin Home redesign — 8 December 2026

Owner-approved reference (1672×941, "quiet luxury"); this pass matches it and replaces the earlier visual pass. Data, calculations, APIs, permissions and navigation are unchanged.
- Shared tokens in `admin-shell.module.css` (`--admin-ivory` #F5F0E9, `--admin-paper` #FFFCF8, `--admin-espresso` #33271B, `--admin-ink` #2D2119, `--admin-bronze` #A66B32, `--admin-champagne` #F3E3D0, `--admin-border` #E6D9CB, shadows, radius, and `--admin-serif`, a system serif stack for the administrator's name and counts; no font download, Tajawal stays the main font).
- Masthead: globe, language and chevron; topbar: serif initial, larger name and role, a rule before "Log out". Sidebar items 46px with 22px icons, bronze order badge.
- Home: champagne silk ribbon behind the greeting and a gift box under the stock panel's corner (`admin-silk-ribbon.webp`, `admin-gift.webp`, cut from the approved design; the gift shows above 1100px only). Four cards (each opens its section: pending orders, Sales history ×2, low stock), counts in the serif, coin-stack icon; latest orders full width; best sellers show orders per product; low stock links to products. Cards: 4 per row on desktop, 2 below 1170px, 1 below 600px; the two lists stack below 1100px.
- `admin-champagne-fold.webp` (previous pass) is no longer used.
- Tests: `tests/admin-home-design.spec.ts` (real order on the isolated runtime; screenshots at 1672×941, 900 and 390, Arabic and English), `tests/staff.spec.ts`.

## Product personalization in a window — 12 December 2026

The product page shows a compact "أضف لمستك · مجانًا" card with a "تخصيص" button instead of the full form. The button opens a window (a bottom sheet on phones) holding the engraving name, custom text, special instructions and the company-logo upload box, which replaced the browser's "No file chosen" control. After "حفظ التخصيص" the card lists what was saved, with "تعديل" and "إزالة". Office-set pages now show the description, set contents and specifications tabs in the right column under "أضف إلى السلة", so the information column sits level with the photos instead of leaving empty space beside them. Validation, file limits and cart behaviour are unchanged.

## Customer reviews — 12 December 2026

Design and content now has a "آراء العملاء" card. Staff with design:write upload a screenshot of a genuine customer review (PNG, JPG or WebP up to 5 MB) with an optional customer name and product. The frontend checks the file by content, re-encodes it as WebP without metadata and stores it by hash in `review-files` beside the database; `/review-images/<name>` serves it publicly. Django stores the review (`CustomerReview`, `ReviewSettings`, migration `catalog.0007`) with its order and visibility and audits every change. Staff can edit the names, hide or show, reorder and delete a review (its file is removed once unused), and switch the whole section off. The home page shows "آراء عملائنا" between the story and "لماذا نحن؟" only while at least one visible review exists: cards in a scrolling row, centred when few, and any card opens the full screenshot. Staff must hide customer phone numbers and profile photos before uploading.

## Home page video — 12 December 2026

Design and content has a "فيديو الصفحة الرئيسية" card. Staff with design:write upload one MP4 or WebM (up to 200 MB, streamed to disk and checked by content) with an optional heading, replace it, switch it off or delete it. Files are stored by hash in `home-videos` beside the database and served publicly at `/home-videos/<name>` with byte ranges; a replaced or deleted file is removed. Django keeps the current file, heading and visibility (`HomeVideo`, migration `catalog.0008`) and audits changes. The home page shows the video under "أطقم المكتب" with controls; it never plays by itself: a large centred play button over a clear still, and the browser controls appear once the customer presses play (with sound), only while a video is uploaded and switched on. Production should move large media to object storage or a video host.

- Presentation: an optional small line, a heading (words after ".." in the accent colour) and a sentence sit centred above the video. The video is shown as it is, the width of the office-set cards, with rounded corners and the browser's own controls (seek, sound, fullscreen, speed).

## Pre-launch clean-up — 12 December 2026

- Contact page: the unsent message form is gone; three cards link to the channels that reach the team (WhatsApp, phone, email from the admin settings). Channels with no value are not shown.
- Footer: the newsletter (no mailing service) is replaced by a "تواصل معنا" column with the WhatsApp link; nothing collects emails.
- FAQ: "Can I place an order now?" now says yes, with cash on delivery, instead of the old preview notice.
- Returns page (`/returns` and `/policies/returns`): the owner's warranty terms (one year against manufacturing defects from purchase; repair or replacement by the company only; void if repaired elsewhere) replace the old order-lookup form.
- Privacy policy (`/policies/privacy`, `privacy-policy.tsx`): the store's published Shopify privacy policy (Arabic, 12 December 2026) as supplied by the owner, with only the sentences about Shopify hosting and processing data removed, and the contact line pointing to the contact page.
- Terms and conditions (`/policies/terms`, `terms-policy.tsx`): written for the new site (none existed on Shopify) and approved by the owner on 12 December 2026.
- `backend/.env` (ignored by Git) holds the local settings and secrets; Django loads it at startup, and real environment variables win. `backend/.env.example` lists every setting with no values. Production gets its own `backend/.env` on the server.
- Admin collections: opening or leaving a collection starts at the top of the page (phones previously opened the editor scrolled past its cards).
- Tests: the Admin sidebar test checks that only granted sections show and none is locked; the checkout sign-up test waits for the form to be interactive before submitting.
- Full suite run: 90 of 98 passed at first; the failures were the obsolete locked-item test, the collections scroll bug, a sign-up test timing issue and load-related flakes, all fixed or passing alone, except `tests/seo-localization.spec.ts` (`/ar/wishlist` now redirects and carries a canonical link), which belongs to the SEO work and was not changed.
- Administration address: `/kent_admin` (was `/admin`, which now shows the not-found page). Invitation links are `/kent_admin/invite/{token}`. The Django admin stays at `KENT_ADMIN_PATH` (default `kent-admin/`) on the backend.
- Social links: "روابط التواصل الاجتماعي" card under التصميم والمحتوى (design:write) sets the Instagram and Facebook links (`SocialLinks`, migration 0010; defaults instagram.com/kentwnlegy and facebook.com/Kentwnl; each link must point at its own network). They appear in the footer and as cards on the contact page; an empty link hides its icon everywhere. Tests: `backend/catalog/test_social_links.py`, `tests/social-links.spec.ts`.


## Moved to Neon PostgreSQL — 13 December 2026

- The store now runs on the owner's Neon PostgreSQL database (`DATABASE_URL` in the ignored `backend/.env`, pooled connection, TLS required). All 38 migrations were applied to Neon, then every record was copied from SQLite with `dumpdata`/`loaddata` and the id sequences reset. All 27 tables match row for row, and a record-by-record comparison of both exports found no differences (2,792 records: 222 products, 259 variants, 2,183 images, 8 orders, staff, customers, settings and audit history).
- `dumpdata` writes times to the millisecond, so 311 rows lost their microseconds; they were restored from SQLite afterwards (only rows that matched SQLite apart from those microseconds). A second check compared every column of every row directly in both databases: identical, with no broken links and id counters ahead of the data. Both databases have the same 31 tables and column counts.
- A copy of the SQLite database before the move is kept at `database/local/kent-before-neon-2026-12-13.sqlite3` (ignored by Git).
- `backend/kent/settings.py`: server-side cursors are off on PostgreSQL (Neon's pooler cannot keep them), and `manage.py test` ignores the `.env` database and runs on a throwaway local SQLite database, so tests never touch live data. Browser tests already set their own SQLite database. Backend tests: 63 of 63 pass.
- Products had no fixed order. SQLite returned them in the order they were added, PostgreSQL in no fixed order, so after the move the first product of each category (the photo on the home category cards) changed. `Product` now orders by `created_at, id` (migration 0011, no database change), which matches the original order for all 222 products.
- Product photos, the home video and uploaded files are files, not database rows; they still live on disk and must be copied to the server at deployment.

## Email codes: account confirmation and forgotten passwords — 13 December 2026

- A new account with a password must confirm its email before it is signed in: registering returns 202 and emails a six-digit code; `POST customers/verify` with the code confirms the email and signs the customer in. Signing in to an unconfirmed account (right password) returns 403 `unverified` and sends a code (not more than once a minute).
- Forgotten password: `/forgot-password` asks for the email, then the emailed code and a new password, and signs the customer in. `/reset-password` redirects there. `customers/password/forgot` answers the same whether or not the email has an account.
- Codes: 15 minutes, 5 wrong attempts, one new code a minute and 6 an hour per account; a new code cancels older ones; only an HMAC of the code is stored (`commerce.EmailCode`, migration `commerce 0007`, applied to Neon). Arabic digits are accepted.
- An unconfirmed registration does not hold the address: the real owner can register it again and the earlier password is replaced. Throwaway email services (mailinator, yopmail, temp-mail and similar) are refused. There is no check that the domain receives mail (that would need a new library).
- Email is sent over SMTP from `backend/.env` (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`). Port 465 uses SSL automatically (`EMAIL_USE_SSL`); 587 uses STARTTLS. For now a Gmail account with an App Password (about 500 emails a day); move to a mailbox on the store domain once it exists. Without `EMAIL_HOST`, development prints emails in the Django terminal; in production a missing or failing mail server answers 503 `send_failed` and keeps no code.
- Browser tests never send email: the isolated backend writes emails to `.test-runtime/data/emails`, and accounts at example.com skip the code (`KENT_TEST_AUTOVERIFY_DOMAIN`, refused when `KENT_DEBUG` is off).
- **Switched off until an email account is set.** The codes are on only when `EMAIL_HOST` is filled in `backend/.env` (or `KENT_EMAIL_CODES=true/false` forces it). While off: registering signs the customer in straight away (the account stays "not confirmed"), an existing password account cannot be registered again (409), the code endpoints answer 503 `unavailable`, and `/forgot-password` points the customer to WhatsApp. `GET customers/codes` tells the storefront which state it is in.
- **Known email providers only:** a password account must use gmail.com, yahoo.com, hotmail.com, outlook.com or icloud.com (`KENT_EMAIL_DOMAINS`); any other address is refused with `fields.email = "provider"`. Google sign-in still accepts any address Google has verified. Tests add example.com/example.org through `KENT_EXTRA_EMAIL_DOMAINS`, refused when `KENT_DEBUG` is off.
- Once codes are switched on, accounts that were never confirmed are asked for a code at their next sign-in.
- Changed 16 December 2026: `POST /api/account/verify` takes the password with the code, and that password is the one kept, so nobody can take over an address by registering it again before its owner confirms. Registering again within the code limits sends no new email. The customer cookie is tied to the password and to an active account: changing or resetting the password signs out every other browser.
- Tests: `backend/commerce/test_email_codes.py` (12) and `tests/email-codes.spec.ts` (4).

## Paymob card checkout

- The checkout shows Visa and Mastercard via Paymob as unavailable until the six Paymob settings in `backend/.env` are complete. Use `PAYMOB_MODE=test`, the HTTPS origin of the test storefront, and test keys and card sale integration IDs on an isolated database. Live credentials and live integration IDs belong to the live environment.
- Apply migration `commerce.0008_paymob_checkout` before enabling Paymob. Cash checkout and the ordinary payment list use existing tables when there are no Paymob orders. The Paymob intention sends the storefront's `/api/paymob/webhook` as its processed callback and `/api/paymob/return/<number>` as the browser return. The browser return shows the current order state. Only a verified transaction callback can confirm the card payment.
- An unpaid card order reserves stock and stays out of the fulfilment queue. The hosted link lasts 15 minutes. After a further 30 minutes, expired checkouts release stock on the next checkout or through `manage.py expire_paymob_checkouts`. Schedule that command on the deployed backend to release stock even when there's no checkout traffic. Late captures or additional captures on the same order appear for review. Refunds and voids need separate reconciliation.
- Staff with the payment permission can open **Payments** to check the order, method, amount, status, date and transaction reference. While the dashboard is open it checks for new confirmed payments every 10 seconds and displays the order number.
- The test suite simulates Paymob responses and callbacks. Complete a sandbox card payment through Paymob on the public test storefront before enabling live mode.

## Media in Supabase Storage

- With `KENT_MEDIA_STORAGE=supabase` (live site) staff uploads, review screenshots and customer order files are stored in Supabase Storage through `backend/files/storage.py` (`SupabaseStorage`); without it, and always in automated tests (`KENT_DATA_DIR`), they stay on disk as before. Buckets: `product-images` (public; `uploads/` and imported `media/`), `review-images` (public), `order-files` (private, served to staff with orders:read by `/order-files/`).
- Neon is unchanged: image records keep their Shopify source URLs and `/uploads/` paths. The imported-photo index (`media.json`) is read from `product-images/media/index.json` on the live site. Storefront product images load straight from Supabase; `/uploads/` and `/review-images/` answer with a redirect to Supabase after the same visibility checks; `/media/` redirects to Supabase too (Django, `backend/files/views.py`).
- `npm run media:sync-supabase` copies local files and the index to Supabase (skips files already stored) and checks that every indexed file is present; `-- --check` only verifies. Run it after `media:download` and before switching the live site to Supabase.
- Home page video: on the live site an uploaded video goes to `product-images/videos/` and `/home-videos/<name>` redirects there (Supabase serves byte ranges). H.265/HEVC MP4 uploads are refused with a message to convert to H.264, because many browsers cannot play them. The bucket file limit follows the Supabase project global upload limit (Storage settings), now 100 MB; the admin screen and server accept videos up to 100 MB to match. The original 1440p HEVC video (40 MB) was converted to 1440p H.264 with fast start (23 MB, same resolution) and the home video record now names it; the original file stays in `database/local/home-videos`.
- Hidden products' 1,049 Shopify source photos without a local copy still load from the Shopify CDN.

## Photos, sharing, search snippets and staff invitations — 16–17 December 2026

- **Product photos fill their frame.** `frontend/src/components/store/card-photo.tsx` (`FittedPhoto`, `CardPhoto`) reads each photo once in the browser (a 128-pixel copy on a canvas; the photo hosts allow it) and finds where the product sits. `frontend/src/lib/photo-fit.ts` then enlarges the photo until the product fills the frame without trimming it, and paints the frame in the photo's own background colour, so no box shows. Used on product cards, the home category cards, the product page photo and thumbnails (clear of the arrows) and the bag. Real scenes (for example a product photographed in its box) fill cards; on the product page they are shown whole, with the space around in the colour of the photo's edge and the photo's edges faded into it. Light grey studio backdrops (the greyest channel between 170 and 252, which catches the silver Trust set's 248) are turned white with a tone curve that leaves darker tones unchanged. The stored photos are never changed. If a photo cannot be read, it is shown whole as before. Dimension photos are unchanged. Tests: `tests/photo-fit.test.ts`.
- **Home banner:** `frontend/public/home/hero-office-set.webp` (55 KB) replaces the 881 KB PNG on the page; the PNG stays as the source.
- **Sharing:** the public pages (home, all products, the three categories, about, contact, FAQ) share `frontend/public/brand/share.jpg` (1200x630, cut from the home banner) as `og:image`, once `KENT_SITE_URL` is set. Products share their own photos and never borrow it.
- **Search snippets:** a product's meta description starts with its name (`name: description`), because many products share one reviewed description. The page text and the sharing description are unchanged.
- **Arabic counts:** `frontend/src/lib/localization/counts.ts` (`arabicCount`) writes counts of orders, pieces, customers and products in correct Arabic (طلب واحد، طلبان، 3 طلبات، 11 طلبًا).
- **Staff invitations on PostgreSQL:** accepting an invitation answered 500 on the live site because PostgreSQL refuses `FOR UPDATE` on a query joined to the optional `invited_by` row; SQLite, used by the tests, ignores the lock. `find_invitation(lock=True)` now reads the invitation without the join, and a test checks that the locked read has no join. The other locked queries were checked on Neon and are accepted.
- **Live data changed at the owner's request** (each recorded in the audit history as "Claude Code (بطلب من المالك)"): the Trust brown set is named «طقم مكتب تراست - بني - 12 قطعة مع ساعة كريستال» (the old name carried two prices while only the 10,500 option exists), and the remaining Linda 13-piece set's link is `/ar/product/طقم-مكتب-لييندا-بني-13-قطعة` (was `copy-of-…-14-…`). Twelve more visible products had links copied from Shopify duplicates or naming the wrong piece count (for example `…-copy`, `copy-of-…`, `…-14-قطعة` for a 13-piece set); each now has a short Arabic link built from its current name. Old links of those twelve now show «page not found»; bags are unaffected because they hold the product id. 23 hidden products still have such links and were left alone.
- **Test orders removed, 17 December:** at the owner's request all eight orders on the live database (#1001–#1008, placed 7–12 December, all tests) were deleted with their lines, payments and events (which also hold the archive marks). The order counter was reset, so the first real order is #1001. Stock was not changed. One test logo file is still in private storage.
- **Review fixes, 17 December:**
  - Saving a product (even only its title) deleted and re-created its variants, so earlier order lines lost their variant and a cancellation or return put no stock back. `save_record` (`backend/catalog/records.py`) now updates variants in place and removes only those left out. Test: `test_editing_a_product_keeps_its_orders_linked_so_cancelling_restocks`.
  - Customer wrong-password attempts are counted in the database (`F()`), as for staff, so attempts sent together cannot outrun the 5-try lock.
  - A double-submitted checkout with the same key returns the first order instead of a server error: the customer row is locked before the lookup.
  - The "at least one active Super Admin" check now locks the rows it counts (Django drops the lock from `count()`).
  - The order page stopped asking for the payment state every 5 seconds once the card payment time is over.
- **More review fixes, 17 December:**
  - **Stock and concurrent edits:** the product editor sends back the product's `version` and each variant's `stockBase`. A stock edit is applied as a difference to the stock saved now, so orders placed while the editor was open are kept. A save from an editor opened before someone else changed the product is refused (409 `stale`, «تغيّر هذا المنتج بعد فتحه…»), and nothing is overwritten. Test: `test_saving_keeps_stock_sold_meanwhile_and_refuses_a_stale_editor`.
  - **Per-address limits** (`backend/kent/throttle.py`, table `accounts.RequestCount`, migration `accounts/0005`). One address may send:
    - 30 staff, customer or Django-admin sign-ins per 15 minutes;
    - 20 registrations, 20 password-reset requests and 20 code resends per hour;
    - 30 code checks, password resets, Google completions and invitation acceptances per 15 minutes;
    - 10 contact messages per hour;
    - 5 guest orders and 5 account orders per hour (owner decision, 20 December; every attempt counts, including refused ones). A guest who goes over sees «طلبات كثيرة من هذا الاتصال. حاول لاحقًا» with its own code, not the 15-minute sign-in message.
  - **How the limits behave:** they use `REMOTE_ADDR`, which is right while OpenLiteSpeed runs Django directly; behind a CDN they would need the CDN's client-address header. If the table is missing (code deployed before `migrate`), requests are let through. Browser tests switch the limits off with `KENT_RATE_LIMITS=off`, which production refuses. Tests: `backend/kent/test_throttle.py`.
  - **Email codes:** an account that has already been used (signed in, ordered or saved an address) is never replaced by someone registering the same unconfirmed email, so codes can be switched on safely.
  - **Dashboard:**
    - It checks the session every minute and says plainly when it has ended and order and message alerts have stopped.
    - Product-save errors show the server's message in the dashboard language, or the general error, never the browser's English text.
    - The customer, new-password and delete-customer windows keep keyboard focus inside and return it when they close.
    - History shows an error instead of loading forever when offline.
  - **Store:**
    - A failed product-data request for the bag is retried, so one dropped connection no longer shows every line as unavailable.
    - The disabled «إتمام الطلب» is no longer a link.
  - **Tests and docs:** `tests/checkpoint.test.ts` cleans up through `safe-fs`, and stale Next.js and Prisma mentions in the brief, the SEO note and `database/README.md` are marked.
- **Still open from the review (smaller):**
  - The account pages (sign-in, checkout, order) are not loaded separately, so the home page also downloads them (about 41 KB compressed).
  - ~~Supabase storage has no test.~~ Tested since 20 December.
  - ~~Logo files from failed checkouts are not cleaned up.~~ Fixed on 20 December.
  - ~~Raising a quantity on an existing order keeps the original unit price.~~ Changed on 20 December: added units cost today's price.
- **Live site, 16 December:** `kentfinetouch.com` without `www` showed Hostinger's parked-domain page (its DNS record points elsewhere and the certificate covers `www` only), and plain `http://` addresses were not redirected to HTTPS (`KENT_SSL_REDIRECT=true` in the server's `backend/.env` does it).

## Full review fixes — 20 December 2026

Owner-approved fixes from the full project review of 19 December.
- **Stock held by unconfirmed orders:** one buyer may have at most 3 orders waiting for review (pending or awaiting payment). Guests are matched by email or mobile, accounts by account. The 4th gets 409 `open_orders`: «لديك 3 طلبات قيد المراجعة بالفعل…» (`check_open_orders` in `commerce/services.py`). `POST /api/checkout` is now limited to 5 an hour per address (`order_limit`), the same as guest orders (owner's choice).
- **Admin customer card without the Customers section:** an Admin with Orders but not Customers saw "جارٍ التحميل…" forever on the order's customer card. Now the card shows only the order's own details and no "عرض العميل" button; a failed fetch no longer spins forever.
- **Guest texts while email is off:** see "Guest checkout" (`emailOn`).
- **Sign-in and registration:** the form now has an explicit `key`, so the two pages never share typed state. A test showed React already remounted it, so this is a guard, not a visible fix.
- **No "حقيبتك فارغة" flash** between placing an order and the confirmation page.
- **Deadlock between saving a product and a checkout:** checkout and order edits lock only the variant rows (`select_for_update(of=("self",))`). Before, they also locked the product row, in the opposite order to a product save.
- **Saved-address id:** a non-numeric or negative `addressId` gets 404 `address` instead of a server error (checkout and order edits).
- **Logos from failed checkouts:** a logo stored for a checkout that then fails (stock, address, limits) is removed, unless an order already uses the same file (`remove_unused_logos`).
- **Units added to an order after a price change** (owner decision, 20 December): they cost the product's current price. The units already bought keep their price, so the added units become a separate line (same personalization) when the price differs. The customer's order editor shows «القطع الإضافية بالسعر الحالي» under that line, and its estimated total uses the same rule (`currentPrice` on each order line).
- **Supabase Storage tests:** `files/test_supabase.py` runs `SupabaseStorage` against an in-memory fake of the REST API (no network): the bucket of each area, upload, read, check, list and delete, missing files, rejected names, failed uploads, public addresses and customer logos in the private bucket. A read-only check of the live site on 20 December: all 630 product image addresses in the catalog answered 200 from Supabase.
- **Product editor without Shopify labels** (owner decision, 20 December): the line «بيانات مستوردة من Shopify · active» is gone, and the note for products with several options now reads «عدد اختيارات هذا المنتج: N. السعر والمخزون هنا للاختيار الأول…». The private import record stays in the database; nothing in the running site talks to Shopify.
- **Still open:** a Paymob payment intention is created while the order rows are locked. To fix when Paymob is turned on.
- Tests: `commerce.test_guest_checkout` (`OpenOrderCapTests`, `CheckoutInputTests`, the `emailOn` test), `commerce.tests.CustomerOrderTests`, `files.test_supabase`, `kent.test_throttle`, `tests/admin-orders-sections.spec.ts`, and the login/register test in `tests/account-pages.spec.ts`.

## Loading placeholders (skeletons) — 22 December 2026

- Storefront: while the next page's data loads, the page area shows grey placeholders in that page's own layout (product grid, product page, home, or text page), after a 150 ms delay so quick moves show nothing (450 ms into or out of a product page, so the product photo can still grow from its card on a normal connection). Only store addresses get it, not a move to the dashboard. Moving between listings (all products, a category, search), or between the tabs or parts of one page (account and its tabs), keeps the current page on screen. Screen readers hear "جارٍ تحميل الصفحة…". Files: `frontend/src/components/store/page-skeleton.tsx`, `page-loading.ts`; wired in `pages/store.tsx`.
- Dashboard: every "جارٍ التحميل…" line became a placeholder (`frontend/src/components/admin-skeleton.tsx`): Home latest orders and best sellers, Orders customer details, Customers, Payments, Messages, Customer service, WhatsApp, Social links, Home video and Reviews. Customers that fail to load now say so with a retry button, instead of loading forever.
- Motion stops for visitors who ask for reduced motion. Checks: `tests/loading-skeletons.spec.ts` (browser) and `tests/page-loading.test.ts` (which address gets which placeholder).
