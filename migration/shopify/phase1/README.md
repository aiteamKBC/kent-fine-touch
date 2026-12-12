# Shopify Phase 1 — private customer/order staging

Shopify is a read-only migration source. This directory contains no operational backend integration. Nothing writes frontend files, `database/local`, source CSVs or product editorial overrides; no mailer, payment provider, fulfillment service or live database is called.

Read the aggregate-only [Arabic audit](AUDIT.ar.md) and [account activation strategy](ACCOUNT_ACTIVATION.ar.md). Neither contains customer records or financial amounts. Raw cells, contacts, notes, original amounts/currencies/statuses/dates and identifiers are restricted to memory or an explicitly requested encrypted staging package. Never copy the package/key into Git, Pages, public directories, support messages or logs. Git exclusion is not encryption or an access-control boundary.

## Run from the project root

```powershell
npx.cmd tsx migration/shopify/phase1/run.ts
npx.cmd tsc -p tests/migration-phase1/tsconfig.json
npx.cmd tsx --test tests/migration-phase1/*.test.ts
```

The audit verifies all four fixed exports: strict UTF-8, column widths, unique headers, required fields, SHA-256 before/after, Git ignore/current tracking and available local Git history. It prepares and replays an in-memory staging transaction, writes only `AUDIT.ar.md` using fixed labels + aggregate counts, and prints counts only. CSV logical record numbering includes the header and differs from physical line numbering for multiline cells. Parsing/driver failures use allowlisted codes, never source-bearing exception stacks. CSV/JSON content is never executed as formulas or rendered as HTML.

Optional persistence is **encrypted only**:

```powershell
# Provision KENT_MIGRATION_KEY securely in the process environment first:
# base64 encoding of a fresh 32-byte key; never put the key in a command/history.
npx.cmd tsx migration/shopify/phase1/run.ts --encrypted-staging
```

This writes AES-256-GCM ciphertext with random nonce, authentication tag and versioned associated data inside the ignored `private/` directory. There is no plaintext staging output and no key file. Protect the key independently through the approved secret manager, restrict Windows folder/file ACLs to the migration operator, and use encrypted disk/backups with a retention/deletion policy. A lost key means the package cannot be recovered. Existing packages are immutable: a rerun decrypts/verifies the same batch rather than overwriting it. No real-data package or persistent key was created during this phase.

## Normalized model and provenance

`schema.sql` is a future **dedicated PostgreSQL staging database** design, not a schema to execute against the application. Tables separate batches/files/raw records, customer snapshots, contacts, address snapshots, channel consent, historical orders, order amounts, line items, shipping snapshots, payment observations, relationship candidates, validation issues and owner resolutions. Raw source records are immutable and content-addressed. Order/source and issue/source join tables preserve multiline provenance. Financial columns use unconstrained `numeric` plus the original text; IDs stay text, not JavaScript numbers or fabricated Shopify IDs. Original timestamps/offsets are retained alongside derived UTC where valid. Unknown/blank/conflicting values remain distinct and unresolved.

- The existing `parseCatalog` is used read-only to derive exactly the current `prd_` handle and `var_` option/occurrence identities. A local imported catalog is compared read-only when present. No SKU becomes an identity; title/options/SKU can propose candidates only. Historical item names/prices/options are not overwritten by current catalog values. Missing source Product/Variant/Line Item IDs prevent confirmed FK assignment.
- Orders group by actual source `Id`. An ID-less continuation joins only where its exported `Name` maps to exactly one source ID. Conflicting header values are preserved in raw rows, selected values remain unknown, and validation issues block downstream approval.
- Customer ID and phone fields use the explicit Shopify Excel-protection apostrophe as a lexical wrapper only. Raw fields remain intact; no country code, contact or identifier is invented. Case/spacing phone/email comparisons create lookup hints, never verified contacts.
- Imported customer/order/product associations are separate unapproved candidates. Snapshot consent cannot enable sending and customer imports cannot enable login. A source status such as paid is preserved even if transaction evidence is absent.
- Pending/void/authorization are not captured funds. Successful sale/capture/refund comparisons use arbitrary precision and the original currency; no FX, guessed fees, inferred refunds or financial corrections occur. Order-vs-item/transaction differences are diagnostics, not replacements for original amounts. A payment observation before order creation is not by itself proof of corruption.

## Idempotency, transactions and PostgreSQL adapter

`preparePlan` builds a deterministic batch ID from all four complete file hashes. `MemoryStagingStore` validates relationships, applies atomically, replays unchanged plans without inserts, rejects immutable payload conflicts and keeps owner decisions separate. A changed source set creates a new versioned batch; previous snapshots are retained. Never sum observations across batches as though they were new transactions.

`stagePostgres(plan, connection)` is an injectable adapter with no connection driver/credentials/network setup. It targets **only `migration_phase1`**, uses parameterized values, an advisory batch lock, explicit BEGIN/COMMIT/ROLLBACK, immutable insert-or-verify semantics and owner-resolution exclusion. It is not invoked by the audit CLI. Execute the schema and exercise the adapter against a disposable PostgreSQL instance only after a separate database review. The automated adapter tests use a recording transaction double, not a real PostgreSQL server; PostgreSQL DDL execution/permissions/restore/performance acceptance remain pending.

Provision a separate database and role with no privileges on application/authentication tables. Remove PUBLIC access; grant the importer only the necessary staging reads/inserts, no update/delete of snapshots or owner resolutions. Disable source-bearing SQL parameter/error logging, use TLS and encrypted storage/backups, audit access without payloads, restrict raw-record access and require approved retention. Do not execute the schema or connect the adapter to operational data during Phase 1.

The transaction export lacks independent Transaction ID / Parent ID, and orders lack Customer ID / Product ID / Variant ID / Line Item ID. Snapshot-local source-record identities guarantee replay of the same export, not cross-export business-event deduplication. Similar rows are preserved and flagged. Do not infer that pending/success observations are the same event or discard a duplicate-looking payment. Obtain additional source identifiers and owner decisions before promotion.

Promotion to operational storage is a separate approved phase: freeze/hash exports, obtain missing identifiers and detail exports, resolve issues/candidates with audit evidence, approve financial reconciliation and marketing/account policies, review security and backups, dry-run in an isolated PostgreSQL database, and reconcile immutable source-to-target counts. No commit/push/deployment/account activation is authorized by these files.

## Verification completed — 2026-12-05

All 19 dedicated migration tests and all 82 existing unit/regression tests passed. The dedicated TypeScript project and root tools TypeScript check passed; ESLint passed for the new migration/test files (the frontend-only page-link rule is inapplicable and disabled only for this CLI invocation). The four original CSV hashes were identical before/after, all four remain ignored/untracked with no available local history entries, and Git HEAD was unchanged. All 2,001 source records were preserved; 6,667 in-memory staging rows replayed with zero new inserts. No encrypted package/key, database import, customer communication or frontend change was made. A real PostgreSQL schema/adapter acceptance run is still required before promotion; its transaction/parameter/error behavior was tested with a synthetic recording connection only.

```powershell
npx.cmd tsc -p tsconfig.tools.json
npx.cmd eslint --config frontend/eslint.config.mjs --rule '@next/next/no-html-link-for-pages: off' 'migration/shopify/phase1/*.ts' 'tests/migration-phase1/*.ts'
npm.cmd test
```
