# Current integration status — 2026-12-05

Claude's frontend refactor is complete and route/UI integration is implemented. See `documentation/SEO_LOCALIZATION_INTEGRATION.md` for current wiring and launch restrictions. The owner explicitly selected **Kent Fine Touch** as the public brand; this does not change historical supplier/company source fields. Product proposal approval and all specification decisions below remain pending; no proposals were applied. Runtime indexing and offers stay hard-disabled until explicit launch approval. The original plan below remains a checklist for future approval/publishing work, not permission to activate environment flags.

## Original pre-integration plan (historical)

# SEO and localization integration plan

This is a plan only. No live product data, shared application file, route, server process or Git history is changed by this review. Integration starts after Claude's P0 work is complete and the shared interfaces are stable.

## 1. Confirm the handoff and accepted content

- Review `OWNER_DECISIONS.ar.md` and record answers by D01–D11, product ID/handle and field. Keep unresolved facts out of new claims rather than filling them from a similar product, photo, slug, shipping assumption or generic template.
- Use `proposals/active-products.en.validated-review.json` as the latest proposal revision. Preserve the original review bundle and Arabic/Shopify evidence. The source audit covers all 47 Active products and 52 variants against the actual CSV; this does not make generated translations owner-approved.
- Category review supports Office Accessories for the two unclassified calendar holders and the unclassified handmade nameplate holder. These are proposals within the already-approved business taxonomy, not reconstructed Shopify collections. Do not derive collections from tags or copy Shopify's broad Office Furniture taxonomy as the store category.
- Keep detail differences such as Brown/Reddish brown, Brown/Dark brown, Wood tone/Light brown, Cherry/Wood tone and Green/Olive distinct from proved contradictions. Preserve the more specific source wording. No automatic color/material overwrite is needed to translate a broader title and narrower description faithfully.
- Accept the evidence-backed English edits and corroborated black Leyenda weight unit independently of unresolved piece counts/colors. Port the accepted lexical fixes into the localization corpus/display glossary in a coordinated follow-up; the current validation overlay deliberately does not edit those frontend helpers while Claude is working.

## 2. Add an explicit translation approval boundary

- Store reviewer/actor, timestamp, locale, approved field, source fingerprint and proposal revision. A source-matching fingerprint is not approval. Require both current source matching and explicit acceptance before using generated English in the live storefront.
- Use the current merged product record after P0, not a historical CSV alone. Check Active/Hidden and `deletedAt` again at application/public-read time. Reject stale approvals after relevant text/options/materials changes.
- Separate source specification corrections from translation edits. A decision that the source count/color is wrong should first become a deliberate, audited editorial correction; the immutable migration source remains intact. Regenerate/review the related English proposal afterward.
- Preserve existing English edits, original Arabic, IDs, handles, variant IDs/options/order, prices and stock behavior. No automatic creation of new sellable products from components or automatic merging of duplicate-looking products.
- Apply only approved fields through the current authorized product mutation/audit mechanism. The current staff model is SUPER_ADMIN/ADMIN; do not restore EDITOR or alter authentication/role enforcement as part of localization integration.

## 3. Wire display localization without rewriting catalog values

- Replace hardcoded labels in the shared storefront/admin only after Claude's handoff. Use the new dictionaries for UI messages; retain Arabic/RTL as default and English/LTR with the existing language selection.
- Resolve product English using approved, current content only. Fall back to Arabic for missing or unapproved English. Never import the internal proposal bundle into a browser component.
- Use canonical glossary IDs for display/filter comparisons while keeping original material/color/option strings. Gold/Silver are color labels, not claims of precious-metal construction. Unknown terms remain a source fallback plus a staff review flag.
- Preserve variant selection and cart line identity. `Title / Default Title` is a hidden display placeholder, not a reason to remove a variant. Resolve D04/D05 before adding newly implied pens, color-specific pages/options or deep links.
- Do not convert body dimensions to packed shipping dimensions. `Variant Grams` is already grams even when the export's display unit is kg; zero is not evidence of a physically weightless product. Component weights cannot be filled from a complete set's shipping/variant weight.

## 4. Connect the existing SEO helpers

- Use one fresh server-side visibility projection for catalog pages, product routes, metadata, JSON-LD and sitemap generation. The independent SEO helpers require operational status/deletion fields; do not pass a stripped public DTO without them or serialize a full private catalog.
- Register root `/sitemap.xml` and `/robots.txt` handlers using `createSeoHandlers` after the shared route contract is stable. Keep request-time generation and no-store behavior at both framework and CDN levels so a newly Hidden/deleted product leaves all public outputs immediately.
- Set `KENT_SITE_URL` only to D11's approved origin. Enable `KENT_SEO_INDEXING` only for the intended production deployment. Preview/unconfigured deployments remain noindex/disallow-all. Match canonical URLs, reciprocal Arabic/English hreflang and Arabic x-default to actual locale routes.
- Wire `pageSeoMetadata` and `productSeoMetadata` through `generateMetadata`; resolve actual visibility and return 404 for Hidden/deleted product URLs before rendering public content. Keep private/customer/search flows and unapproved policy placeholders out of the sitemap.
- Render only script-safe serialized Product JSON-LD for the resolved public product. The existing Product helper assumes the Kent Fine Touch brand: before integrating it, add an approved per-product brand projection or omit unresolved brand output for the IBISStore records (D10). Do not silently relabel a supplier/vendor field as a manufacturer.
- Exclude unresolved material/quality claims from newly published structured fields until D07 is settled. Do not promise ratings, certifications, shipping, returns or rich-result eligibility without evidence. Keep `KENT_SEO_OFFERS_ENABLED` false until checkout and authoritative price/stock rules are operational. No artificial Offer expiry dates or discounts.

## 5. Shared-file touch list — deferred

Expected coordinated edits are the public locale page's metadata/visibility path, root layout only if metadata defaults need adjustment, storefront/admin presentation, a narrow server projection/approval adapter, approved product field updates through the authorized mutation path, and new sitemap/robots routes. Any additions to the product contract or environment setup must be reviewed against Claude's finished P0 changes. The independent SEO/localization modules and this review should be integrated without unrelated auth, permissions or API rewrites.

## 6. Validate before activation

- Run isolated SEO, localization and validation tests/typechecks first. Test source/approval staleness, exact Arabic retention, supported glossary normalization, variant identity, unchanged prices/stock, zero/incomplete variants, unknown specification omission, Hidden direct URLs, anonymous DTOs and sitemap/JSON-LD exclusion.
- Run browser tests only with the project's isolated mirror/test-data support and `tests/support/safe-fs.ts` cleanup, never against the developer server or `database/local/`. Check Arabic/English canonical/hreflang, current metadata, source-language fallback, safe JSON-LD, mobile/desktop layout, and price/stock/variant consistency.
- Any production build comes after Claude's coordination and uses the disposable mirror where appropriate; do not run it concurrently against the shared dev checkout. Compare protected catalog/CSV/media hashes after mutation tests.
- Commits and pushes remain separate explicit owner approvals. No commit, push, deployment or live translation application is authorized by this plan alone.
