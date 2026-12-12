# Independent bilingual localization foundation

These presentation helpers are now integrated with the split storefront. `store-dictionaries.ts` centralizes existing storefront copy and reuses bilingual keys from `dictionaries.ts`. The old component import is a compatibility facade. `labels.ts` translates interface/option names only, preserving every source option value and identity. Authentication and permissions are unchanged.

`dictionaries.ts` supplies matching Arabic/English keys for navigation, catalog, forms, cart, wishlist, customer account layouts, customization, product administration and review messages. `translate(locale, key, parameters)` is typed, checks required placeholders and returns text rather than HTML. Arabic result counts use a count label rather than applying an incorrect English plural rule.

`localizeTerm`, `localizeTermList`, `localizeAttribute` and `localizeVariantOption` produce display proposals with the untouched source, a lookup key, a canonical term ID and `requires-review` status. Glossary values cover the actual catalog colors/materials/features and option labels. Lookup normalization handles whitespace/case, Arabic diacritics/tatweel and common alif/yaa forms; it never rewrites source data. Unknown terms remain unchanged and are flagged for review rather than guessed. Green and olive, brown and reddish brown, and wood tone and wood material remain distinct. Color "Gold" is a color label, not a claim that a product is made of gold.

Semicolon/comma-separated attributes retain their source string and individual source terms. Variant names, values, ordering and identity remain untouched; the helper only proposes their labels. Shopify's `Title / Default Title` placeholder can be hidden by a later UI integration without deleting or changing the variant. Component variants remain variants. The browser-safe glossary contains no hidden product titles or full catalog records.

Generated glossary/value translations still require review and are not applied in the storefront. Product English proposals remain outside browser code under `migration/localization/proposals/` and are never imported by runtime modules. `public-copy.ts` publishes saved English titles/descriptions only when the existing translation state is `complete`; otherwise the original Arabic fallback is used. Stored Arabic/English, review state and product specifications remain unchanged. A new approval workflow and applying proposals to saved products remain deferred.

Example of proposal generation for review, without changing source values:

```ts
import { localizeAttribute, localizeVariantOption, translate } from "./index";

translate("ar", "catalog.resultCount", { count: 47 });
localizeAttribute("Material", "wood; leather", "ar");
localizeVariantOption({ name: "color", value: "Gold" }, "ar");
```

See `migration/localization/README.md` for the source-based translation bundle and review safeguards. Use the dedicated commands in that file; do not run a concurrent production build or restart the development server for this foundation.
