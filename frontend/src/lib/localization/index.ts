export { LOCALIZATION_REVIEW_STATUS } from "./contracts";
export type {
  LocalizationLocale,
  LocalizedTerm,
  TermDefinition,
  TermKind,
} from "./contracts";
export {
  ar,
  en,
  dictionaries,
  translate,
  DICTIONARY_REVIEW_STATUS,
} from "./dictionaries";
export type { TranslationKey } from "./dictionaries";
export {
  localizeAttribute,
  localizeTerm,
  localizeTermList,
  localizeVariantOption,
  normalizeTermLookup,
} from "./normalize";
export { termDefinitions } from "./terms";
