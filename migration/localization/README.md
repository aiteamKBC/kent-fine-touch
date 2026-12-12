# Active-product English translation proposals

This is an independent review bundle, not a product import or a publication step. No existing catalog data or shared application file is edited. It reads a current source snapshot and merges local editorial overrides read-only, then proposes translations only for Active products with `deletedAt === null`.

## Prepared bundle

`proposals/active-products.en.review.json` contains **47 title proposals and 47 description proposals**, all marked generated, `requires-review` and `publishable: false`. The corpus contains source-based editorial translations, not an API-backed machine translation service. Model-name romanizations, source marketing/quality claims and ambiguous source content remain subject to owner review.

Each product record includes:

- Existing product ID/handle for matching, with no invented Shopify identifiers.
- Exact original Arabic title/description HTML and existing English text. Original whitespace/HTML is preserved in these fields; parsed evidence is kept separately.
- Proposed English title and full paragraph-by-paragraph description in plain text, with explicit generated/review status.
- A source-to-English evidence trail for each parsed source segment. No source paragraph is silently replaced with a generic description.
- Arabic/English presentation proposals for actual attributes and option labels, retaining original names/values.
- Source fingerprint and an issue list. Unknown text is retained for review; the generation command refuses to write a complete review bundle while title/segment coverage or numeric-token preservation is unresolved.

The prepared bundle has zero untranslated source segments/titles and zero numeric-token differences. Figures, dimensions, weights, counts and title-embedded prices are preserved from the respective source fields; no missing specification is inferred. Source title prices are not treated as current variant prices or a discount feature.

The audit records 9 title/body color differences, 1 color-metafield/detail difference, 2 title/body piece-count conflicts, 38 empty source fields, 1 missing weight unit, and 4 stray/incomplete source fragments. These are review observations, not automatic corrections. For example, a Silver title and Gold description remain independently translated as written; a 14-piece title with an 11-piece body is not reconciled by inventing components. Empty weights/dimensions are stated as not provided. The weight `10` without a unit is not changed to `10 kg`.

UK design/manufacturing, material purity/genuine leather/protective-treatment and engraving claims are translated from the source and explicitly flagged where applicable; they are not newly verified certifications or enabled customization services. One unclear base-material term is flagged without guessing its material. Original `Copy` text is retained with a review flag. Stray `admin`, incomplete `الا` and standalone punctuation fragments remain in the original snapshot/evidence but are explicitly excluded from the proposed English description with review issues.

## Isolated checks (from project root, PowerShell)

```powershell
node node_modules/tsx/dist/cli.mjs --test tests/localization/foundation.test.ts
node node_modules/typescript/bin/tsc --project tests/localization/tsconfig.json
```

The dedicated tests use synthetic fixtures and the new review artifact only; they do not write/read the changing live catalog or Claude's test fixtures. The standalone typecheck is non-incremental and emits no build artifacts. No production build, server restart, commit or push is involved.

## Preparing a future review revision

```powershell
node node_modules/tsx/dist/cli.mjs migration/localization/prepare-proposals.ts --output=migration/localization/proposals/another-review-bundle.json
```

The output must be a **new** JSON file under `migration/localization/proposals/`; exclusive creation refuses to overwrite an existing review bundle. The command never writes to `database/local/`, CSV files, shared configuration or application code. It records input snapshot hashes and checks for source changes before writing. If new/edited source text lacks a translation mapping, the coverage report fails visibly instead of guessing.

## Later review/integration

The bundle is internal review content and is not served from `public/` or imported by browser code. Approving or publishing it is deliberately not implemented here. A future staff review must verify each proposal, resolve source conflicts with the owner, confirm that the record is still Active/non-deleted, and compare `sourceFingerprint` against the then-current product using `isProposalCurrent`. A current fingerprint only indicates that the source matches; it does not approve a translation. Existing English must never be silently overwritten, and original Arabic must remain available. The saved product/variant keys and ordering must not change when display labels are adopted.
