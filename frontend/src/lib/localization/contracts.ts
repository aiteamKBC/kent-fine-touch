export type LocalizationLocale = "ar" | "en";
export const LOCALIZATION_REVIEW_STATUS = "requires-review" as const;
export type TermKind =
  "color" | "material" | "attribute" | "option" | "feature" | "component";
export type TermDefinition = Readonly<{
  id: string;
  ar: string;
  en: string;
  aliases?: readonly string[];
}>;
export type LocalizedTerm = Readonly<{
  source: string;
  lookup: string;
  canonicalId: string | null;
  value: string;
  matched: boolean;
  reviewStatus: typeof LOCALIZATION_REVIEW_STATUS;
}>;
