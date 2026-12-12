import type { LocalizationLocale } from "./contracts";
import { translate, type TranslationKey } from "./dictionaries";

// Interface labels only. Unknown names and ALL source option/attribute values
// are preserved. This does not use the unapproved glossary/value translations.
const keys: Record<string, TranslationKey> = {
  color: "catalog.color",
  colour: "catalog.color",
  "اللون": "catalog.color",
  material: "catalog.material",
  "الخامة": "catalog.material",
  size: "catalog.size",
  "المقاس": "catalog.size",
  title: "catalog.option",
};
export function productLabel(name: string, locale: LocalizationLocale): string {
  const key = name.trim().toLocaleLowerCase("en");
  return Object.hasOwn(keys, key) ? translate(locale, keys[key]) : name;
}
