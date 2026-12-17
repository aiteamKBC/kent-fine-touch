# Kent Fine Touch shared project rules

Read `documentation/PROJECT_BRIEF.md` and `documentation/IMPLEMENTATION_STATUS.md` before changing behavior. The owner's explicit instructions take precedence.

- Work in this checkout. The interface is a React app (Vite, React Router) in `frontend/`; Django in `backend/` owns every API, cookie, file and page head (`documentation/REACT_MIGRATION.md`). The live site is OpenLiteSpeed: the static React build plus Django, no Node at runtime (`documentation/DEPLOY_OPENLITESPEED.md`).
- Windows/PowerShell: use `npm.cmd` and `npx.cmd`. Never change execution policy.
- The customer storefront is Arabic-only and RTL. Keep the independent staff language controls, bilingual fields, and translation review state.
- Preserve supplied logos and source Arabic. Use actual product photography with `object-fit: contain`.
- Exactly two operational statuses: Active and Hidden. Visibility is independent of inventory. Deletion is soft.
- Keep CSVs, private catalog/source rows, costs, runtime state, secrets, and generated media/builds out of Git and public bundles.
- Use stable handle/option identities, never SKU identities. Re-import must preserve editorial overrides. Do not invent Shopify IDs or collections.
- Enforce permissions in the Django views; the interface only mirrors them. Every view names who may call it; one that does not is closed. Development role selection is a localhost-only preview, disabled in production.
- Staff roles are exactly SUPER_ADMIN and ADMIN. The former EDITOR role is removed: never re-add it, accept it in sessions or map it to another role. Keep historical EDITOR audit entries unchanged.
- Do not add coupons, gift wrapping/messages, phone login, or corporate/B2B quote flows. Browsing needs no account. Buying works with an account or as a guest (owner decision, 17 December 2026): guests give an email, pay cash on delivery only, and follow the order from a private emailed link; see "Guest checkout" in `documentation/IMPLEMENTATION_STATUS.md`.
- Staff sales history is approved (owner decision, 6 December 2026): Admin › History shows transactions (who bought what, when, for how much), customers (purchase counts and activity) and products sold (units, orders, revenue). It must be computed from real recorded orders only; never fabricate or estimate figures, and never show sales figures to customers.
- Never imply unconfigured authentication, payments, shipping, messaging or policies are operational.
- Run focused tests, typecheck, lint and build for relevant changes. Browser tests start their own isolated server (see below); they never use the developer's servers.
- Keep APIs out of the React app: it calls Django at `/api/...` on the same site and holds no secret or server code.

Backend: Django + Django REST Framework in `backend/` (owner decision), owning the database and every API (`backend/kent/api_routes.py`); the React app calls it. Neon (PostgreSQL) via `DATABASE_URL` in `backend/.env`; SQLite when it is empty and in tests. Media on disk or in Supabase Storage. Run backend tests with `npm.cmd run backend:test`. Never commit `backend/.venv/` or SQLite files.

## Isolated browser testing

- Run `npm.cmd test` (unit) and `npx.cmd playwright test` (browser). The browser run builds the React app into the ignored `.test-runtime/web` and starts its own Django on port 3100 (`KENT_TEST_PORT`; 3000 is refused), which serves that build and the API. Never point tests at the developer's servers or at `database/local/`.
- Test data is regenerated from the canonical CSV (read only) into `.test-runtime/data` on every run and served through `KENT_DATA_DIR`. Its location is fixed; do not add overrides that redirect it.
- All automatic cleanup goes through `tests/support/safe-fs.ts`: it deletes only paths whose real location is strictly inside the marked `.test-runtime/` directory, and unlinks links without following them. Do not add raw `rm`/`unlink` cleanup elsewhere in tests. Playwright output also lives in `.test-runtime/playwright`.
- The test Django reads the downloaded photos from `database/media/` without writing them. Never delete or rewrite `database/media/`, the CSV, or `database/local/` from tests; verify their hashes are unchanged after mutation tests. Tests read stored data through `manage.py test_inspect` (refuses any database but the isolated one), never through an API back door.
- Storefront pages are React Router routes (`frontend/src/routes.tsx`) whose loaders call Django; each API reply carries only the products that page renders (card DTOs for listings), never the full catalog. Django answers each page URL with the build's `index.html` and that page's title, description, image and JSON-LD (`backend/web/`).

## Git workflow — all future development sessions

- Do not create a Git commit after every individual change. Accumulate related changes during development.
- Continue implementing and testing normally without committing; do not stop routine development to request a commit.
- Create a commit only when the owner explicitly requests or approves that commit. Approval for an earlier commit does not authorize later commits.
- Never push changes without the owner's explicit approval for the push. Commit approval does not authorize pushing.
- Preserve all existing commits and Git history. Do not amend, rewrite, squash, rebase, reset away, or otherwise remove existing commits.
- Leave this instruction update uncommitted. These rules apply immediately and to all future sessions in this project.
