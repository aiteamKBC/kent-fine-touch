# Kent Fine Touch shared project rules

Read `documentation/PROJECT_BRIEF.md` and `documentation/IMPLEMENTATION_STATUS.md` before changing behavior. The owner's explicit instructions take precedence.

- Work in this checkout. The Next.js App Router application lives in `frontend/`.
- Windows/PowerShell: use `npm.cmd` and `npx.cmd`. Never change execution policy.
- Arabic/RTL is the default; English/LTR must remain usable. Keep independent bilingual fields and translation review state.
- Preserve supplied logos and source Arabic. Use actual product photography with `object-fit: contain`.
- Exactly two operational statuses: Active and Hidden. Visibility is independent of inventory. Deletion is soft.
- Keep CSVs, private catalog/source rows, costs, runtime state, secrets, and generated media/builds out of Git and public bundles.
- Use stable handle/option identities, never SKU identities. Re-import must preserve editorial overrides. Do not invent Shopify IDs or collections.
- Enforce shared permissions in server handlers. Development role selection is a localhost-only preview, disabled in production.
- Do not add revenue/sales dashboards, coupons, gift wrapping/messages, guest checkout, phone login, or corporate/B2B quote flows.
- Never imply unconfigured authentication, payments, shipping, messaging or policies are operational.
- Run focused tests, lint, typecheck, and build for relevant changes. Browser tests require the local dev server.
- Preserve the generated Next.js guidance in `frontend/AGENTS.md`; consult the installed documentation for the installed version.

Future backend: NestJS, PostgreSQL, Prisma, S3-compatible media. These are not prerequisites for this local milestone.
