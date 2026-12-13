# Kent Fine Touch shared project rules

Read `documentation/PROJECT_BRIEF.md` and `documentation/IMPLEMENTATION_STATUS.md` before changing behavior. The owner's explicit instructions take precedence.

- Work in this checkout. The Next.js App Router application lives in `frontend/`.
- Windows/PowerShell: use `npm.cmd` and `npx.cmd`. Never change execution policy.
- The customer storefront is Arabic-only and RTL. Keep the independent staff language controls, bilingual fields, and translation review state.
- Preserve supplied logos and source Arabic. Use actual product photography with `object-fit: contain`.
- Exactly two operational statuses: Active and Hidden. Visibility is independent of inventory. Deletion is soft.
- Keep CSVs, private catalog/source rows, costs, runtime state, secrets, and generated media/builds out of Git and public bundles.
- Use stable handle/option identities, never SKU identities. Re-import must preserve editorial overrides. Do not invent Shopify IDs or collections.
- Enforce shared permissions in server handlers. Development role selection is a localhost-only preview, disabled in production.
- Staff roles are exactly SUPER_ADMIN and ADMIN. The former EDITOR role is removed: never re-add it, accept it in sessions or map it to another role. Keep historical EDITOR audit entries unchanged.
- Do not add coupons, gift wrapping/messages, guest checkout, phone login, or corporate/B2B quote flows. Buying requires an account (email and password); browsing does not.
- Staff sales history is approved (owner decision, 6 December 2026): Admin › History shows transactions (who bought what, when, for how much), customers (purchase counts and activity) and products sold (units, orders, revenue). It must be computed from real recorded orders only; never fabricate or estimate figures, and never show sales figures to customers.
- Never imply unconfigured authentication, payments, shipping, messaging or policies are operational.
- Run focused tests, lint, typecheck, and build for relevant changes. Browser tests start their own isolated server (see below); they do not use the dev server on port 3000.
- Preserve the generated Next.js guidance in `frontend/AGENTS.md`; consult the installed documentation for the installed version.

Backend: Django + Django REST Framework in `backend/` (owner decision), owning the database and APIs; the React/Next.js frontend calls it. SQLite in development, Neon (PostgreSQL) as the target via `DATABASE_URL`; S3-compatible media. Run backend tests with `npm.cmd run backend:test`. Never commit `backend/.venv/` or SQLite files.

## Isolated browser testing

- Run `npm.cmd test` (unit) and `npx.cmd playwright test` (browser). The browser run starts its own `next dev` on port 3100 (`KENT_TEST_PORT`; 3000 is refused) from a disposable mirror of `frontend/` in the ignored `.test-runtime/` folder. Never point tests at the developer's server or at `database/local/`.
- Test data is regenerated from the canonical CSV (read only) into `.test-runtime/data` on every run and served through `KENT_DATA_DIR`. Its location is fixed; do not add overrides that redirect it.
- All automatic cleanup goes through `tests/support/safe-fs.ts`: it deletes only paths whose real location is strictly inside the marked `.test-runtime/` directory, and unlinks links without following them. Do not add raw `rm`/`unlink` cleanup elsewhere in tests. Playwright output also lives in `.test-runtime/playwright`.
- Downloaded photos are served to the mirror through a read-only junction. Never delete or rewrite `frontend/public/media`, the CSV, or `database/local/` from tests; verify their hashes are unchanged after mutation tests.
- Production builds can run from the mirror: `KENT_TEST_PORT=3101 node node_modules/tsx/dist/cli.mjs tests/support/isolated-server.ts --production` builds and serves it without disturbing a running dev server.
- Storefront pages are real routes under `frontend/src/app/[locale]/` with server-side loaders; send each page only the products it renders (card DTOs for listings), never the full catalog.

## Git workflow — all future development sessions

- Do not create a Git commit after every individual change. Accumulate related changes during development.
- Continue implementing and testing normally without committing; do not stop routine development to request a commit.
- Create a commit only when the owner explicitly requests or approves that commit. Approval for an earlier commit does not authorize later commits.
- Never push changes without the owner's explicit approval for the push. Commit approval does not authorize pushing.
- Preserve all existing commits and Git history. Do not amend, rewrite, squash, rebase, reset away, or otherwise remove existing commits.
- Leave this instruction update uncommitted. These rules apply immediately and to all future sessions in this project.
