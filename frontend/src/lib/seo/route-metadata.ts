import type { Metadata } from "next";
import { translate, type TranslationKey } from "../localization/dictionaries";
import type { SeoLocale } from "./contracts";
import { excludedSeoMetadata, pageSeoMetadata } from "./metadata";
import type { SeoPageId } from "./pages";
import { runtimeSeoConfig } from "./runtime-policy";

export const categorySeoPages = {
  "office-sets": "officeSets",
  accessories: "accessories",
  crystal: "crystal",
} as const satisfies Record<string, SeoPageId>;

export function publicPageMetadata(locale: SeoLocale, page: SeoPageId) {
  return pageSeoMetadata(runtimeSeoConfig(), locale, page);
}

const privateTitles: Record<string, TranslationKey> = {
  cart: "cart.title",
  wishlist: "wishlist.title",
  search: "actions.search",
  account: "navigation.account",
  login: "account.signIn",
  register: "account.register",
  "forgot-password": "account.forgotPassword",
  "reset-password": "account.resetPassword",
  checkout: "cart.checkout",
  "order-confirmation": "account.orderConfirmation",
  tracking: "account.tracking",
  returns: "account.returns",
  policies: "navigation.policies",
};

export function privatePageMetadata(locale: SeoLocale, page: string): Metadata {
  const key = Object.hasOwn(privateTitles, page) ? privateTitles[page] : null;
  const title = key ? `${translate(locale, key)} | Kent Fine Touch` : "Kent Fine Touch";
  return {
    ...excludedSeoMetadata(),
    title: { absolute: title },
    description: translate(locale, "preview.checkoutUnavailable"),
  };
}
