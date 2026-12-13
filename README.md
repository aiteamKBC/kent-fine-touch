# Kent Fine Touch

An Arabic local storefront and product-management preview built with Next.js App Router, React, TypeScript and Tailwind CSS. No Shopify API or production service is required.

## Windows quick start

Open PowerShell in `C:\Users\KENT\Projects\Kent-Fine-Touch`:

```powershell
npm.cmd ci
npm.cmd run import:products
npm.cmd run dev
```

Open **http://127.0.0.1:3000/ar** (storefront) or **http://127.0.0.1:3000/kent_admin** (local administration). Existing English storefront links redirect to the corresponding Arabic page. Keep the terminal running; Ctrl+C stops it. Restart from the project root with `npm.cmd run dev`. Do not change PowerShell execution policy.

The canonical private CSV is `migration/shopify/products_export_1.csv`. The supplied original logo files live in `assets/brand/`; the exact copies needed by the running application are `frontend/public/brand/logo-dark.png` and `frontend/public/brand/logo-light.png`. Root duplicates were removed only after SHA-256 comparisons confirmed that the destination files were identical. No differing file was overwritten. CSVs are intentionally ignored by Git. On a fresh checkout, copy your private CSV into that canonical location before importing. An absent CSV produces an explicit error; the UI can run empty without it.

## Local product management

At `/kent_admin`, sign in with a staff account. The Products page contains all non-deleted products, including Hidden products. Search, filter, add, edit prices/stock/options/images/bilingual descriptions, change visibility, configure customization, and soft-delete. Save updates the server-side local files and storefront on refresh. New products default to Active. Zero prices and incomplete variants cannot be added to the cart.

Local browser tests can create a role preview session in `next dev` on localhost/127.0.0.1. A signed HttpOnly cookie lasts up to eight hours; restarting the server invalidates preview sessions. Role restrictions (Admin cannot manage all staff or technical integrations) are checked in the UI and in mutation/read handlers. The former Editor role was removed; an old Editor cookie is treated as signed out and is never promoted. There is no production customer authentication, checkout, order placement or payment processing.

## Commands

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run import:products
npm.cmd test
npm.cmd exec -- playwright install chromium
npm.cmd exec -- playwright test
```

Browser tests are isolated from your local product data and from the dev server on port 3000. `playwright test` starts its own server on port 3100 from a disposable mirror of `frontend/` in the ignored `.test-runtime/` folder, with `KENT_DATA_DIR` pointing at a temporary fixture regenerated from the canonical CSV on every run. Test products, edits, deletions and audit entries exist only in that fixture; `database/local/`, the CSV and downloaded photos are never written (photos are served read-only through a directory junction). Override the port with `KENT_TEST_PORT` (3000 is refused). Test cleanup can only delete paths whose real location is inside the marked `.test-runtime/` folder (`tests/support/safe-fs.ts`); Playwright output is kept in `.test-runtime/playwright`. Screenshots and traces are in ignored `test-results/`. Unit tests reconcile the supplied private export and test multiline CSV, sanitization, identities, visibility, permissions, stock and default status. Media checkpoint regression tests cover temporary Windows locks, recovery after a failed save, and concurrent saves preserving the newest manifest.

`npm.cmd run build` checks a production build. To inspect it, stop dev first, then run `npm.cmd run start --workspace frontend`; administration preview remains disabled. Use `npm.cmd run dev` for product management.

## Data and media

- `database/local/imported.json`: private source snapshot with raw migration references.
- `database/local/editorial.json`: local editorial overrides and audit trail (actor, timestamp, before/after). Back up this directory; it is ignored by Git.
- `migration/shopify/reports/import-report.json`: detailed private reconciliation report.
- `database/local/media.json`: mapping from source URL to verified local WebP preview asset.
- `frontend/public/media/`: downloaded preview photos; ignored by Git.
- Cart and wishlist are browser-local and survive refresh. They do not represent production orders.

Re-running the importer replaces only the source snapshot, keyed by stable IDs. Local edits and soft deletion records take precedence as complete editorial overrides; upstream changes to edited products require deliberate reconciliation. Products absent from a subsequent CSV are not treated as an authorized deletion; review removals manually. Raw rows preserve prices, original inventory, options, weights, costs, metafields and source status privately. No invented Shopify numeric IDs are added.

Download visible images first, resume after interruption, or opt into the complete migration queue:

```powershell
npm.cmd run media:download -- --limit=55
npm.cmd run media:download
npm.cmd run media:download -- --all
```

The downloader prioritizes all Active primary photos, then Active galleries, then Hidden media only with `--all`. It accepts the supplied Shopify CDN host, decodes source images, saves bounded WebP preview copies and verifies the saved file. The checkpoint manifest persists atomically after each success, with bounded retries for temporary Windows file locks. A failed checkpoint does not prevent subsequent saves; checkpoint warnings are reported separately from failed image downloads, and final checkpoint failure stops the command. Existing entries are re-opened before skipping. Reports distinguish new downloads, verified existing files, and remaining Active/full-catalog images. Failed URLs are reported and retried on the next run. Run one downloader at a time.

All **652 distinct photos used by the 47 Active products** now have verified local preview copies, including galleries and variant photos. Public photo responses use `/media/` paths and were checked with Shopify CDN blocked in Chromium. Hidden-product photos used in administration, full-size archival originals and independent production object storage remain pending; any source image URL not mapped by the adapter still depends on its original host.

## Structure and direction

`frontend/` contains the runnable app; `migration/shopify/` the importer/downloader; `assets/brand/` preserved logo copies; `backend/` and `database/` the future architecture contracts; `documentation/` approved scope and implementation status. Next.js/React dependencies and root `package-lock.json` are checked in. Self-hosted Tajawal fonts include Arabic and Latin subsets in weights 400, 500 and 700, together with their OFL license. The storefront and administration share this font without external font requests.

See [the project brief](documentation/PROJECT_BRIEF.md), [implementation status](documentation/IMPLEMENTATION_STATUS.md), and [API contract](backend/API_CONTRACT.md). Future NestJS/PostgreSQL/Prisma/S3 services are not required to run this preview.
