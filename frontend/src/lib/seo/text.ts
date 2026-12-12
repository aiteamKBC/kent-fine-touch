import { load } from "cheerio";
import type { SeoLocale, SeoText } from "./contracts";

export function seoText(value: SeoText, locale: SeoLocale): string {
  return value[locale].trim() || value.ar.trim() || value.en.trim();
}

/** Parse HTML and decode entities. Never copy HTML markup into metadata/JSON-LD. */
export function plainSeoText(html: string, maxLength = 180): string {
  const $ = load(html, undefined, false);
  $("script,style,noscript,template,iframe,object").remove();
  $("br").replaceWith(" ");
  $("p,li,div,h1,h2,h3,h4,td,th").append(" ");
  const text = $.root().text().replace(/\s+/gu, " ").trim();
  const chars = Array.from(text);
  return chars.length > maxLength
    ? `${chars
        .slice(0, Math.max(0, maxLength - 1))
        .join("")
        .trimEnd()}…`
    : text;
}
