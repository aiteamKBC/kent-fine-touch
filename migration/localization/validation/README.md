# Source validation of the 47 Active-product proposals

The validation pass reads the actual canonical Shopify CSV directly with `csv-parse`, the current merged server-side catalog, and the previous independent review bundle. It does not import the changing live adapter/parser, mutate products, or modify frontend helpers/shared application files. The previous proposal bundle and completed SEO/localization foundations remain intact.

`../proposals/active-products.en.validated-review.json` is a new, still-unapproved revision. It records a per-product source audit, precise evidence corrections, CSV record ordinals (not physical line numbers for multiline CSV), source hashes, current category versus supported suggestion, actual options/prices, source material/color fields, dimensions and source variant weights. All generated fields remain `requires-review` and `publishable: false`.

All 47 titles and description text bodies were compared against the raw Shopify export and current Arabic snapshot. Material/color/feature metafields, category/type evidence and all 52 Active variant option combinations/prices were checked. CSV source rows and internal costs are never copied into the review output. The review makes 38 evidence-limited changes across 21 proposal records, including one title wording fix; it does not settle conflicting colors/counts, remove Copy, merge products or approve unsupported claims.

The unit correction is deliberate: the black Leyenda source body gives a set weight of 10 without a unit; the same complete-set variant explicitly exports `Variant Grams=10000.0` and `Variant Weight Unit=kg`, supporting 10 kg. This is not a conversion of 10000 grams into 10000 kg, and a full-set weight is never assigned to component descriptions. Empty/zero values elsewhere remain unestablished. The earlier source-based proposal remains unchanged as an audit reference.

Only `OWNER_DECISIONS.ar.md` and `MISSING_SPECS.ar.md` contain owner-action questions. `INTEGRATION_PLAN.md` is a deferred developer handoff, not an integration performed now. Product references P01–P47 match the validation ledger.

Dedicated read-only checks from project root:

```powershell
node node_modules/tsx/dist/cli.mjs --test tests/localization-review/validation.test.ts
node node_modules/typescript/bin/tsc --project tests/localization-review/tsconfig.json
```

The review writer uses exclusive creation and refuses to overwrite its existing output. A later source change requires a new review revision and renewed approval; never bypass a stale-source failure by changing a fingerprint. No build, server restart, staging, commit or push is part of this pass.
