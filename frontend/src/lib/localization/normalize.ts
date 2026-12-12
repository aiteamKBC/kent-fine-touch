import {
  LOCALIZATION_REVIEW_STATUS,
  type LocalizedTerm,
  type LocalizationLocale,
  type TermDefinition,
  type TermKind,
} from "./contracts";
import { termDefinitions } from "./terms";

/** Lookup normalization only. Callers retain the untouched original source. */
export function normalizeTermLookup(source: string): string {
  return source
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ى/gu, "ي")
    .trim()
    .replace(/\s+/gu, " ")
    .toLowerCase();
}

const indexes = new Map<TermKind, Map<string, TermDefinition>>();
for (const [kind, definitions] of Object.entries(termDefinitions)) {
  const map = new Map<string, TermDefinition>();
  for (const term of definitions as readonly TermDefinition[])
    for (const alias of [term.id, term.ar, term.en, ...(term.aliases || [])]) {
      const key = normalizeTermLookup(alias);
      if (map.has(key) && map.get(key)!.id !== term.id)
        throw new Error(`Ambiguous ${kind} alias: ${alias}`);
      map.set(key, term);
    }
  indexes.set(kind as TermKind, map);
}

export function localizeTerm(
  kind: TermKind,
  source: string,
  locale: LocalizationLocale,
): LocalizedTerm {
  const lookup = normalizeTermLookup(source);
  const term = indexes.get(kind)?.get(lookup);
  return {
    source,
    lookup,
    canonicalId: term?.id || null,
    value: term ? term[locale] : source,
    matched: Boolean(term),
    reviewStatus: LOCALIZATION_REVIEW_STATUS,
  };
}

export function localizeTermList(
  kind: TermKind,
  source: string,
  locale: LocalizationLocale,
) {
  const terms = source
    .split(/[;,،]/u)
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => localizeTerm(kind, value, locale));
  return {
    source,
    terms,
    value: terms.map((term) => term.value).join(locale === "ar" ? "، " : ", "),
    reviewStatus: LOCALIZATION_REVIEW_STATUS,
    hasUnknown: terms.some((term) => !term.matched),
  };
}

export function localizeAttribute(
  name: string,
  value: string,
  locale: LocalizationLocale,
) {
  const label = localizeTerm("attribute", name, locale);
  const kind =
    label.canonicalId === "color"
      ? "color"
      : label.canonicalId === "material"
        ? "material"
        : label.canonicalId === "desk-organizer-features"
          ? "feature"
          : null;
  const content = kind
    ? localizeTermList(kind, value, locale)
    : {
        source: value,
        value,
        hasUnknown: true,
        terms: [],
        reviewStatus: LOCALIZATION_REVIEW_STATUS,
      };
  return {
    source: { name, value },
    label,
    content,
    reviewStatus: LOCALIZATION_REVIEW_STATUS,
  };
}

export function localizeVariantOption(
  option: Readonly<{ name: string; value: string }>,
  locale: LocalizationLocale,
) {
  const label = localizeTerm("option", option.name, locale);
  const placeholder =
    label.canonicalId === "title" &&
    normalizeTermLookup(option.value) === "default title";
  let value: LocalizedTerm;
  if (placeholder)
    value = {
      source: option.value,
      lookup: normalizeTermLookup(option.value),
      canonicalId: "default-title",
      value: locale === "ar" ? "الخيار الافتراضي" : "Default option",
      matched: true,
      reviewStatus: LOCALIZATION_REVIEW_STATUS,
    };
  else
    value = localizeTerm(
      label.canonicalId === "color"
        ? "color"
        : label.canonicalId === "material"
          ? "material"
          : "component",
      option.value,
      locale,
    );
  if (!value.matched) {
    const pieces = normalizeTermLookup(option.value).match(
      /^(\d+)\s*(?:قطعة|قطع)(\s+مع علبة مناديل)?$/u,
    );
    if (pieces)
      value = {
        ...value,
        canonicalId: `pieces:${pieces[1]}${pieces[2] ? ":tissue-box" : ""}`,
        value:
          locale === "ar"
            ? `${pieces[1]} قطعة${pieces[2] ? " مع حافظة مناديل" : ""}`
            : `${pieces[1]} pieces${pieces[2] ? " with tissue box holder" : ""}`,
        matched: true,
      };
  }
  return {
    source: { ...option },
    label,
    value,
    display: !placeholder,
    reviewStatus: LOCALIZATION_REVIEW_STATUS,
  };
}
