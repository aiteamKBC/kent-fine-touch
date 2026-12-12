// Route allowlists for the storefront. Anything else is a 404, including
// valid pages followed by unnecessary trailing path segments.
export const isLocale = (value: string): value is "ar" => value === "ar";
export const storeCategories = [
  "office-sets",
  "accessories",
  "crystal",
] as const;
export type StoreCategory = (typeof storeCategories)[number];
export const isStoreCategory = (value: string): value is StoreCategory =>
  (storeCategories as readonly string[]).includes(value);
// Single-segment information, account and checkout-preview pages.
export const supportingPages = [
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "checkout",
  "order-confirmation",
  "account",
  "tracking",
  "returns",
  "about",
  "contact",
  "faq",
  "policies",
] as const;
// The only pages with a second segment, and their allowed values.
export const supportingSections: Record<string, readonly string[]> = {
  account: ["profile", "addresses", "orders"],
  policies: ["privacy", "terms", "returns"],
};
export const isSupportingPage = (value: string) =>
  (supportingPages as readonly string[]).includes(value);
export const isSupportingSection = (page: string, section: string) =>
  !!supportingSections[page]?.includes(section);
// Dynamic route parameters may arrive encoded or decoded depending on the path.
export function decodeParam(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
