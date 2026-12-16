// The browser tests' expectation for plain metadata text: HTML parsed,
// entities decoded, hidden elements removed, whitespace collapsed, cut with
// an ellipsis. Django's catalog/presentation.py plain_text must agree.
import { load } from "cheerio";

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
