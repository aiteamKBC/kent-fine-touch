# Replaceable backend contract

Current Next.js server handlers call a file adapter in `frontend/src/lib/data.ts`. The catalog/public DTO and shared permission model are in `frontend/src/lib/model.ts` and `permissions.ts`. Replace this adapter with NestJS services without exposing migration rows to clients. Current routes are local-preview transport, not a finalized production API.

| Route | Current behavior | Production replacement |
| --- | --- | --- |
| GET /api/catalog | Active, non-deleted product DTOs; no-store | Paginated catalog/search with the same visibility predicate |
| GET /api/admin/products | Local signed staff preview required; complete non-deleted catalog | Verified staff identity + products:read |
| POST /api/admin/products | Zod validation + products:write + same Origin; upsert/soft-delete; atomic state/audit write | Transactional commands, RBAC, optimistic revision checking |
| POST /api/preview-session | Development localhost role preview only | Remove; real secure staff session/identity provider |
| GET /api/admin/:operation | Permission check, then explicit pending-integration message | Separate services with server-enforced operation permissions |

Source `Product` includes bilingual content, stable UUID/hash IDs, exactly Active/Hidden, category, ordered images/alt, variants/options, decimal-like prices, inventory tracker/policy/raw quantity, customization and soft-deletion. Public product serialization is an explicit allowlist. Source rows, costs, historical pricing, original status and translation flags are private. Actual Shopify identifiers may be added only from a future source that supplies them.

Use integer minor units or PostgreSQL numeric/Prisma Decimal for production money. Add tax/currency contracts, reservations, payment idempotency, order state machines and authoritative cart validation before accepting orders. Browser state and current public prices do not authorize a purchase.

Future services: NestJS modules for catalog/inventory, customers/auth, staff/RBAC, cart/orders, payments/refunds, shipping/returns, CMS and audit. Email/password + Google + account verification/recovery; no phone login/guest checkout. Admin may not grant Super Admin or read technical secrets. Editor never reads customer/order/payment/report data.

Media upload requires authorized signed S3-compatible uploads, server MIME/size validation, malware scanning and independent object verification before publication. Local logo customization currently persists an image data URL in browser storage only and must become an authorized object reference in future orders.

Production requirements pending: staff/customer identity, CSRF/session hardening, rate/size limits, centralized auditing, concurrency control, database transactions, secret management, backup/recovery, accessibility/SEO review, payment/shipping integrations and approved policy content. Current file writes serialize only within one Node process; do not deploy as a multi-process commerce system.
