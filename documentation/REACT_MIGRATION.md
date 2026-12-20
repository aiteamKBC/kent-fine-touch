# Moving from Next.js to React (Vite) + Django

Owner decision, 15 December 2026. The live server is Hostinger with **OpenLiteSpeed**, which serves only two things: static files, and Python (Django). Next.js needs a Node server that keeps running, which this host does not offer. So:

- **Django** owns every API, every cookie and session, every file upload, Supabase Storage, payments, SEO and the HTML for each page. No endpoint lives anywhere else.
- **React (Vite)** is the interface only: static files produced by `npm run build`. It holds no API, no secret and no server code, and it talks to Django at `/api/...` on the same domain.
- **Neon** remains the database, and only Django talks to it.

Work happens on the `react-migration` branch.

> **Current state (16 December 2026).** All phases are complete. There is one API, under `/api/...` (routes in `backend/kent/api_routes.py`). The old `/api/v1` API and the service token (`service_auth.py`, `ServiceOnly`) were removed. Authentication is `kent/auth.py`, and a view with no permission is closed (`kent.permissions.Closed`). The phase notes below are a historical record: where they say `/api/v1/...` the address is now `/api/...`, and where they mention the service token, it no longer exists.

## Live server layout

```
OpenLiteSpeed (one domain)
├── /assets/*, /brand/*, /fonts/*   static files from the React build
└── everything else                 Django (WSGI / LSAPI)
      ├── /api/...                  JSON API
      ├── /uploads/, /order-files/, /review-images/, /home-videos/, /media/
      ├── /robots.txt, /sitemap.xml
      └── page URLs (/ar/..., /kent_admin...)  React's index.html with each page's
                                    title, description, image and JSON-LD filled in
```

Same origin, so cookies work without CORS. In development, Vite proxies `/api` and the file paths to Django on port 8000.

## Phases

Each phase ends with Django tests passing. The old Next.js app keeps working until phase 5 replaces it.

### 1. Sign-in and sessions in Django
Today the Next server signs the cookies and Django trusts headers sent with a service token (`backend/kent/service_auth.py`). Django takes this over:
- A cookie authentication class that returns the same `ServicePrincipal`, so existing views keep their permission checks unchanged.
- Staff cookie `kent-staff`: signed, 8 hours, extended while active, invalid after a password change (session-auth-hash), `SameSite=Strict`.
- Customer cookie `kent-customer`: signed, 30 days, `SameSite=Lax`.
- An Origin check on every POST, PUT and DELETE that uses a cookie. It replaces `sameOrigin` and `fromThisSite`.
- The following endpoints set or clear these cookies:
  - staff: login, logout, session renewal, password change, invitation accept;
  - customers: login, register, verify, password reset, logout.
- The Google browser flow: state, PKCE and nonce cookie; callback redirects; the pending cookie for completing sign-up.
- The development role preview, enabled only with DEBUG.
- The checks the Next routes made before calling Django (id formats, action allow-lists, picking only known fields), and the 204 response for guests on the bag.

### 2. Files and media in Django
- Storage on disk or in Supabase, ported from the Next.js app's `lib/media/storage.ts`. It keeps the same buckets:
  - `product-images`, with `uploads/`, `media/` and `videos/` (public);
  - `review-images` (public);
  - `order-files` (private).
- Product image upload: sniff the format, decode HEIC, then rotate, resize to fit 4096 and re-encode with Pillow and pillow-heif. Files are named by sha256.
- Review screenshots: fit 1400×2400, WebP. Customer order logos: data URL of at most 1 MB, fit 2048.
- Home video upload: raw body streamed to a temp file, 100 MB limit, MP4/WebM sniffing, HEVC refused.
- File URLs:
  - `/uploads/<name>`: public when an active product uses it, otherwise staff only;
  - `/order-files/<name>`: staff only;
  - `/review-images/<name>`;
  - `/home-videos/<name>`: byte ranges, or a redirect to Supabase;
  - `/media/<file>`.
- Clean-up: delete replaced videos and review images, release uploads a product no longer uses, and sweep orphans older than 24 hours.

### 3. Catalog and admin logic in Django
- The public product projection:
  - allow-list fields; show English only when the translation is complete;
  - image kinds from the review JSON files;
  - image addresses mapped through `media.json` and the Supabase index.
- Endpoints for the catalog, cards by id, a product by handle, the home page data, and the order-edit product picker and its detail view.
- Office-set and product-detail copy rules, with their four review JSON files (moved to `backend/catalog/data/`).
- Admin catalog: previews, kinds and office-set fields.
- Admin collections: saved order first, then by price.
- Product save rules:
  - sanitize the HTML description;
  - `local_<uuid>` ids, and renaming variant ids that collide;
  - translation status, status default, normalising image kinds, merging office-set copy;
  - checking that uploaded files exist.
- History CSV export (BOM, CRLF, guard against formula injection).
- Paymob browser `return` and `resume` redirects, and the size and format checks on the webhook.

### 4. SEO and page HTML in Django
- `robots.txt` and `sitemap.xml`. Indexing stays off until the owner approves it.
- For each page URL, Django returns the React `index.html` with the title, description, canonical, Open Graph and Twitter tags filled in. Product pages also get the Product JSON-LD.
- Redirects: `/` → `/ar`, `/en/*` → `/ar/*` (308), and `/ar/wishlist` → `/ar/products`.
- Pages that need a signed-in customer redirect to login, as the Next pages did.

### 5. The React app (Vite + React Router)
- A new app with the same components and CSS (Tailwind v4, CSS modules, Tajawal fonts, `public/brand`).
- `next/link`, `next/navigation` and `next/image` are replaced with React Router and plain `<img>`.
- Data that pages loaded on the server is fetched from Django instead.
- Every `router.refresh()` becomes a refetch.
- `ViewTransition` needs checking on stable React.
- The admin stays a single page with sections.
- Once it matches the current site, the Next.js app is deleted.

### 6. Tests, deployment and clean-up
- Point the Playwright browser tests at Django plus the React build, on isolated ports and data as before.
- Remove the service token path from Django.
- Write an OpenLiteSpeed setup guide (virtual host, rewrite rules, Python app, environment variables, build steps).
- Update `IMPLEMENTATION_STATUS.md`, `AGENTS.md` and the backend README.

## Progress

| Phase | State |
|---|---|
| 1. Sign-in and sessions | done (Django side) |
| 2. Files and media | done (Django side) |
| 3. Catalog and admin logic | done (Django side) |
| 4. SEO and page HTML | done (Django side) |
| 5. React app | done: `frontend/` passes all 107 browser tests on Django |
| 6. Tests, deployment, clean-up | done: Playwright (107), Django (180) and unit tests (65) passed at the time (current counts in `IMPLEMENTATION_STATUS.md`); `/api/v1` and the service token removed; setup guide in `DEPLOY_OPENLITESPEED.md`. The Next.js app is deleted, and the React app, built in `web/`, now has the folder name `frontend/` |

## Phase 1: what Django now provides

Cookies are signed by Django (`backend/kent/browser_session.py`) and read by
`BrowserAuthentication` (`backend/kent/service_auth.py`). It gives every browser
request the same principal the views already use.

**Secure by default.** A view that declares no permission is now limited to
the Next.js server's service token (`ServiceOnly`, `backend/kent/permissions.py`).
A view only becomes reachable from a browser when it says who may call it:
`AllowAny`, `IsCustomer` or `require(...)`.

That is why the full product records (`products`, `collections`, including
hidden and deleted products) are still closed to browsers. Phase 3 adds the
public projections for them.

| Endpoint | What it does |
|---|---|
| `POST /api/v1/staff/login` | Sets `kent-staff` (8 h, Strict) and ends a role preview |
| `POST /api/v1/staff/logout` | Clears it |
| `POST /api/v1/staff/session` | Renews it for another 8 h; 401 when the account is gone or its password changed |
| `GET /api/v1/staff/me` | The signed-in staff member, or `{staff:null, preview:{role, permissions}}` in a development role preview |
| `POST`/`DELETE /api/v1/staff/preview` | Development role preview (DEBUG and localhost only) |
| `POST /api/v1/staff/me/password`, `POST /api/v1/staff/invite/<token>/accept` | Set the cookie again |
| `POST /api/v1/customers/{register,login,verify,password/reset}` | Set `kent-customer` (30 days, Lax) on success |
| `POST /api/v1/customers/logout` | Clears it |
| `GET /api/v1/customers/me/bag` with `X-Kent-Guest-Ok: 1` | 204 for a visitor who is not signed in |
| `GET /api/account/google/start?next=` | Sets the flow cookie and redirects to Google |
| `GET /api/account/google/callback` | The address registered in Google Cloud, unchanged |
| `GET /api/account/google/pending`, `POST /api/account/google/complete` | The password step after Google |

A customer who is not signed in now gets 401 `signed_out`, not 403.

Every POST, PUT and DELETE from a browser must carry an `Origin` that names
this host. Paymob's webhook is exempt (`KENT_ORIGIN_EXEMPT`), because Paymob
signs it with HMAC instead.

Tests: `backend/accounts/test_browser.py`.

**For deployment:** Google's `redirect_uri` is built from the request. Behind
OpenLiteSpeed, Django must therefore see `https`: set `SECURE_PROXY_SSL_HEADER`
if OpenLiteSpeed proxies to Django (phase 6 guide).

## Phase 2: what Django now provides

The `files` app has these modules:
- `files/storage.py`: disk or Supabase, with the same buckets as before.
- `files/images.py`: photos are checked with Pillow and pillow-heif.
- `files/videos.py`: the video upload is streamed to disk; HEVC is refused.
- `files/views.py`: upload and file addresses.

Tests never touch Supabase. `manage.py test` uses a throwaway folder; the
isolated browser tests use `KENT_DATA_DIR`.

| Address | Rule |
|---|---|
| `POST /api/v1/media` (multipart `file`) | Product photo upload, `products:write`. JPG, PNG, WebP or HEIC (stored as JPG), at most 10 MB, fit 4096, metadata removed. Answers 201, or 200 when the same image is already stored |
| `POST /api/v1/reviews` (multipart `image`, `customerName`, `productName`) | Review screenshot, stored as WebP, fit 1400×2400. Deleting a review removes its file |
| `POST /api/v1/home-video/upload` | The raw video as the body; title in `X-Video-Title` (URI-encoded). MP4 or WebM, 100 MB, HEVC refused (`code: "codec"`). A replaced or deleted video file is removed |
| `POST /api/v1/checkout` from a browser | `personalization.logo` must be a data URL (PNG, JPG or WebP, 1 MB). It is stored in the private order files. A browser can never name a stored file |
| `GET /uploads/<name>` | Public when an active product uses it; otherwise staff (`products:read`) only |
| `GET /order-files/<name>` | Staff (`orders:read`) only, never cached |
| `GET /review-images/<name>`, `GET /media/<file>` | Public |
| `GET /home-videos/<name>` | Byte ranges on disk |

With Supabase, the public addresses redirect to Supabase. The private order
files are read by Django. `DATA_UPLOAD_MAX_MEMORY_SIZE` is 8 MB, because a
checkout carries logos as data URLs.

New Python packages: Pillow, pillow-heif and nh3 (nh3 is for phase 3).

## Phase 3: what Django now provides

The rules live in `backend/catalog/presentation.py` (public projection,
office-set and product-detail copy, delivery addresses),
`catalog/storefront.py`, `catalog/staff_catalog.py` and
`commerce/browser_extra.py`. On the live Neon data, Django's answers match
the Next.js server's: 45 public products and cards, 213 admin products and the
collections, with no differences.

| Endpoint | Rule |
|---|---|
| `GET /api/v1/storefront/catalog` | Visible products as cards, and the collections. Anyone |
| `GET /api/v1/storefront/cards?ids=` | Cards by id (100 at most). Anyone |
| `GET /api/v1/storefront/home` | Categories, the first 8 office sets in saved order, reviews, the video. Anyone |
| `GET /api/v1/storefront/products/<handle>?locale=` | A visible product's page with its office-set or detail copy and 4 related products; 404 otherwise |
| `GET /api/v1/customers/me/order-items?category&offset&q` | Products in stock to add while editing an order, 12 at a time. Signed-in customers |
| `GET /api/v1/customers/me/order-items/detail?handle=` | The short preview before adding one |
| `GET /api/v1/admin/products`, `GET /api/v1/admin/collections` | The admin catalog and collections. `products:read` |
| `POST /api/v1/admin/products/save` | Create, update or delete (`{id, action:"delete"}` only). `products:write`. Same checks as the old form schema; unknown keys dropped; description HTML cleaned with nh3; uploads the product stopped using are deleted when no product uses them |
| `GET /api/v1/history/<tab>/csv?from&to&q&sort&category&sold` | Every row as a CSV for Excel: Arabic headers, BOM, CRLF, formulas neutralised. Same permissions as the tab |
| `GET /api/paymob/return/<n>?lang=` | 303 to the order confirmation page. Payment status comes only from the webhook |
| `GET /api/paymob/resume/<n>?lang=` | 303 to Paymob for the signed-in customer's card order, otherwise to the order page |
| `POST /api/paymob/webhook?hmac=` | The address Paymob is configured with: 128-hex `hmac` (403), body at most 256 KB (413), JSON (400), then the signature check. No Origin rule |

The office-set and detail rules now look up the review files by the stored
image address and change addresses to Supabase only at the end. The Next.js
code changed them first, so with Supabase on, reviewed office descriptions
and detail frames could be missing.

## Phase 4: what Django now provides

`backend/web/` (`seo.py` ports the Next.js app's `lib/seo`; `pages.py` holds the
page addresses). Django reads the React build's `index.html` from
`KENT_WEB_DIST` (default `frontend/dist`). It takes out the build's own `<title>`,
description and robots tags and puts each page's tags at `<!--kent-head-->`,
or before `</head>`. It reads the file again when a new build replaces it.
Without a build it answers with a minimal page. Pages are never cached
(`no-store`), because redirects depend on the visitor's cookie.

| Address | Answer |
|---|---|
| `/` | 307 to `/ar` |
| `/en`, `/en/...` | 308 to the same address under `/ar`, query kept |
| a page address ending in `/` | 308 without it |
| `/ar`, `/ar/products`, `/ar/category/<office-sets\|accessories\|crystal>`, `/ar/about`, `/ar/contact`, `/ar/faq` | The page with its public title and description |
| `/ar/product/<handle>` | A visible product: its reviewed title, description and images; JSON-LD when `KENT_SITE_URL` is set. Otherwise 404 |
| `/ar/cart`, `/ar/search`, account, checkout and policy pages | Kept out of search results (no canonical, images or social cards) |
| `/ar/wishlist` | 307 to `/ar/products` |
| `/ar/login`, `/ar/register` | Signed in: 307 to `next` (checkout, account or account/orders only) or the account |
| `/ar/forgot-password` | Signed in: 307 to the account. `/ar/reset-password` leads here |
| `/ar/checkout` | Signed out: 307 to `/ar/login?next=checkout` |
| `/ar/account`, `/ar/account/<tab>`, `/ar/order-confirmation` | Signed out: 307 to login (`next=account`, or `account/orders` for the orders tab) |
| `/ar/tracking` | 307 to the account's orders, or to login first |
| `/kent_admin`, `/kent_admin/invite/<token>` | The admin page; the invitation page sends no referrer |
| any other address (not `/api/`, `/static/` or the Django admin) | 404, with the page so React shows "page not available" |
| `/robots.txt`, `/sitemap.xml` | `Disallow: /` and an empty sitemap |

Indexing and price offers stay off in code (`POLICY` in `backend/web/seo.py`), not by
an environment setting: turning them on needs the owner's approval of the
domain and the launch. `KENT_SITE_URL` must be an explicit HTTPS origin. When
it is set, pages get canonical addresses and product pages get JSON-LD
without offers.

Two small changes from Next.js: private pages use the store's description
instead of the old "checkout services are not connected yet" text, and the
admin page title is Arabic.

In development, Vite serves its own `index.html`, so these tags appear only
when Django serves the build. The React app sets the visible title itself as
well.

## Phase 5: the React app (`frontend/`)

Vite, React 19.3 and React Router 8. The screens are the Next.js components
and CSS, moved as they were (`frontend/src/components`, `frontend/src/styles`), with
`next/link` and `next/navigation` replaced by `frontend/src/lib/navigation.tsx`
(React Router underneath) and `next/image` by plain `<img>`.

- **Pages** (`frontend/src/routes.tsx`): each address has a loader that fetches
  the page's data from Django and redirects or answers 404 as the Next.js
  page did. `router.refresh()` loads the page's data again. The store
  (`pages/store.tsx`, with `storefront.css`) and the administration
  (`pages/admin.tsx`) load as separate parts.
- **API**: the screens call the same `/api/...` addresses as before. Django
  answers them (`backend/kent/browser_api.py`) with its `/api/v1` views and
  the replies the Next.js server gave. The few that chose a view by the
  request's `action` or method have small adapters there. Two quiet checks
  were added so pages can ask without a 401 in the console:
  `GET /api/account/session` and `GET /api/v1/staff/me` with
  `X-Kent-Guest-Ok: 1`.
- **Titles**: Django writes them on a full page load; on moves inside the app
  `lib/titles.ts` sets the same titles.
- **Fonts**: Tajawal from `/fonts` (`styles/fonts.css`).
- **Development**: `npm run frontend:dev` (Vite on port 3000, forwarding `/api`
  and the file addresses to Django on 8000), or `npm run frontend:build` and open
  Django directly: with DEBUG on, Django also serves the build's `/assets`,
  `/brand`, `/fonts` and `/home` (`KENT_SERVE_WEB_BUILD`).
- **Browser tests**: `tests/support/isolated-server.ts` builds `frontend/` into
  `.test-runtime/web` and runs Django alone on port 3100 with the fixture
  data. Next.js is no longer started.

Leaving the development role preview now ends only the preview, as in
Next.js; it used to sign the staff member out too.
