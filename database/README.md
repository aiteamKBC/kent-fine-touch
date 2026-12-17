> **Historical (December 2026).** This note predates the Django backend. Products, orders, customers and the audit history now live in Django's database (Neon PostgreSQL in production, SQLite in tests); see `documentation/REACT_MIGRATION.md` and `documentation/IMPLEMENTATION_STATUS.md`. The "Future PostgreSQL + Prisma entities" below were never built as written. `database/local/` is still the owner's local data folder and is never deleted.

# Storage direction

The local milestone uses ignored `local/imported.json`, `local/editorial.json` and `local/media.json`. Do not place this folder under `frontend/public/`. Back up local editorial state before removing anything. Imports never alter `editorial.json`; full product overrides win until staff reconcile source changes deliberately. A single process queues writes and atomically renames the state file containing the override and audit entry together.

Future PostgreSQL + Prisma entities:

- Product / ProductTranslation / Variant / Option / Attribute / Category / ProductCategory / MediaAsset.
- MigrationRun / MigrationSourceRecord / MigrationIssue / EditorialRevision / AuditEvent.
- Customer / CustomerIdentity / VerificationToken / Address / StaffUser / Role / Permission.
- Cart / CartLine / CustomizationConfiguration / Order / OrderItemSnapshot / InventoryLocation / InventoryMovement / Reservation.
- PaymentConfiguration / PaymentAttempt / Transaction / Refund / ShippingZone / ShippingRate / Shipment / TrackingEvent / ReturnRequest.
- CmsPage / HomeSection / NavigationItem / LocaleContent / Review (genuine imported/verified content only).

Enforce Active/Hidden as an enum plus nullable deletedAt. Keep visibility independent from inventory. Unique migration product key: source + handle; variants: product + normalized options + disambiguating source occurrence, never SKU. Variant IDs survive identical reruns; if option identity changes upstream, reconcile before applying local edits. Preserve raw negative stock and original status separately. Use decimal prices, immutable order snapshots and foreign-key historical references. Collections need an actual collections source rather than guessed tag membership. Objects move to independent S3-compatible storage with checksums/manifests.

No PostgreSQL server, Prisma migration or credentials are required for the current UI.
