import { createHash } from "node:crypto";
import { load } from "cheerio";
import {
  localizeAttribute,
  localizeTerm,
  localizeVariantOption,
  normalizeTermLookup,
} from "../../frontend/src/lib/localization/normalize";
import { termDefinitions } from "../../frontend/src/lib/localization/terms";
import {
  modelTranslations,
  phraseTranslations,
  titleTranslations,
} from "./corpus";

export type LocalizableProduct = Readonly<{
  id: string;
  handle: string;
  status: "Active" | "Hidden";
  deletedAt: string | null;
  title: Readonly<{ ar: string; en: string }>;
  description: Readonly<{ ar: string; en: string }>;
  attributes: Readonly<Record<string, string>>;
  variants: readonly Readonly<{
    options: readonly Readonly<{ name: string; value: string }>[];
  }>[];
}>;
export type TranslationIssue = Readonly<{
  code: string;
  detail: string;
  source?: string;
}>;
function sentenceKey(value: string) {
  return normalizeTermLookup(value)
    .replace(/^[\s.,،:؛]+|[\s.,،:؛]+$/gu, "")
    .replace(/\s*:\s*/gu, ":");
}
const phrases = new Map(
  phraseTranslations.map(([ar, en]) => [sentenceKey(ar), en]),
);
const titles = new Map(
  titleTranslations.map(([ar, en]) => [normalizeTermLookup(ar), en]),
);
const models = new Map(
  modelTranslations.map(([ar, en]) => [normalizeTermLookup(ar), en]),
);

export function descriptionSegments(html: string): string[] {
  const $ = load(html, undefined, false);
  $("script,style,iframe,object,template,noscript").remove();
  $("br").replaceWith("\n");
  $("p,h1,h2,h3,h4,h5,h6,li,div,tr").append("\n");
  return $.root()
    .text()
    .split("\n")
    .map((line) => line.replace(/\s+/gu, " ").trim())
    .filter(Boolean);
}

const labels = [
  ["النوع", "Type"],
  ["الاستخدام", "Use"],
  ["اسم الشركة", "Company name"],
  ["بلد الصنع", "Country of manufacture"],
  ["المادة", "Material"],
  ["الابعاد", "Dimensions"],
  ["اللون", "Color"],
  ["لون الحامل", "Holder color"],
  ["لون لوحة الاسم", "Nameplate color"],
  ["لون الساعة", "Clock color"],
  ["وزن القطعة", "Item weight"],
  ["وزن الطقم", "Set weight"],
] as const;

function phrase(source: string): string | null {
  const key = sentenceKey(source);
  if (phrases.has(key)) return phrases.get(key)!;
  for (const kind of ["component", "color", "material"] as const) {
    const term = localizeTerm(
      kind,
      source.replace(/^[\s.,،]+|[\s.,،]+$/gu, ""),
      "en",
    );
    if (term.matched) return term.value;
  }
  const model = key.match(/^طقم\s*\(\s*(.*?)\s*\)$/u);
  if (model && models.has(model[1])) return `${models.get(model[1])} set`;
  if (key === "( بني )طقم ليلك") return "Lilac set (brown)";
  const count = key.match(
    /^يتكون الطقم من (\d+) قطعة مصنعين من خشب الزان الطبيعي والجلد الفاخر حيث تم تصميم القطع في شركة كنت في بريطانيا$/u,
  );
  if (count)
    return `The set consists of ${count[1]} pieces made from natural beech wood and fine leather; the pieces were designed by Kent in Britain`;
  return null;
}

function translatedValue(value: string, label: string): string | null {
  const translated = phrase(value);
  if (translated) return translated;
  if (label === "Dimensions" && /^\s*[\d.\s*×xcm]+\s*$/iu.test(value))
    return value;
  if (label === "Company name" && /^[\w -]+$/u.test(value)) return value;
  if (label.endsWith("weight")) {
    const kg = sentenceKey(value).match(/^(\d+(?:\.\d+)?)\s*كيلو$/u);
    if (kg) return `${kg[1]} kg`;
  }
  return null;
}

function translateSegment(source: string): {
  value: string;
  translated: boolean;
  issues: TranslationIssue[];
} {
  const key = sentenceKey(source);
  const issues: TranslationIssue[] = [];
  if (["admin", "الا", ""].includes(key))
    return {
      value: "",
      translated: true,
      issues: [
        {
          code: "source-artifact-excluded",
          detail:
            "A stray or incomplete source fragment was excluded from the English proposal only; original Arabic is preserved.",
          source,
        },
      ],
    };
  const exact = phrase(source);
  if (exact !== null) return { value: exact, translated: true, issues };
  if (key === "وزن الطقم:10 . اللون:اسود")
    return {
      value: "Set weight: 10 (unit not provided). Color: Black",
      translated: true,
      issues: [
        {
          code: "missing-weight-unit",
          detail:
            "The source gives 10 without a weight unit. No unit was inferred.",
          source,
        },
      ],
    };
  for (const [ar, en] of labels) {
    const label = sentenceKey(ar);
    let value: string | undefined;
    if (key === label && source.includes(":")) value = "";
    else if (key.startsWith(`${label}:`))
      value = source
        .slice(source.indexOf(":") + 1)
        .replace(/^[\s.]+|[\s.]+$/gu, "");
    else if (key.endsWith(`:${label}`))
      value = source
        .slice(0, source.lastIndexOf(":"))
        .replace(/^[\s.]+|[\s.]+$/gu, "");
    if (value !== undefined) {
      if (!value)
        return {
          value: `${en}: not provided in source`,
          translated: true,
          issues: [
            {
              code: "missing-source-value",
              detail: `${en} has no value in the source.`,
              source,
            },
          ],
        };
      const translated = translatedValue(value, en);
      if (translated !== null)
        return { value: `${en}: ${translated}`, translated: true, issues };
    }
  }
  return {
    value: source,
    translated: false,
    issues: [
      {
        code: "untranslated-source-segment",
        detail:
          "Unknown source text was retained for review rather than guessed.",
        source,
      },
    ],
  };
}

/** Relevant public source fields only; no source rows, costs, SKUs or inventory. */
export function sourceFingerprint(product: LocalizableProduct): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        id: product.id,
        handle: product.handle,
        title: product.title,
        description: product.description,
        attributes: Object.fromEntries(
          Object.entries(product.attributes).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        ),
        options: product.variants.map((v) => v.options),
      }),
    )
    .digest("hex");
}

export function numberTokens(value: string): string[] {
  return value.match(/\d+(?:\.\d+)?/gu) || [];
}

function sourceIssues(
  product: LocalizableProduct,
  segments: readonly string[],
): TranslationIssue[] {
  const issues: TranslationIssue[] = [];
  const body = segments.join("\n");
  const normalized = sentenceKey(body);
  if (/\bcopy\b/iu.test(product.title.ar))
    issues.push({
      code: "copy-marker-in-title",
      detail:
        "The source title contains Copy; the marker was preserved rather than silently removed.",
    });
  if (
    modelTranslations.some(([name]) =>
      normalizeTermLookup(product.title.ar).includes(normalizeTermLookup(name)),
    )
  )
    issues.push({
      code: "model-transliteration-needs-review",
      detail:
        "Romanization of the product/model name requires brand-owner review.",
    });
  if (normalized.includes("بريطانيا") || normalized.includes("البريطانية"))
    issues.push({
      code: "source-origin-claim-needs-verification",
      detail:
        "UK design/company-specification claims are source claims, not independently verified certifications.",
    });
  if (normalized.includes("حفر") || normalized.includes("ليزر"))
    issues.push({
      code: "source-customization-claim-needs-review",
      detail:
        "Engraving is mentioned in source prose. No customization setting or operational service was enabled.",
    });
  if (
    normalized.includes("100 %") ||
    normalized.includes("الجلد الاصلي") ||
    normalized.includes("ضد السوائل")
  )
    issues.push({
      code: "source-quality-claim-needs-verification",
      detail:
        "Material purity, genuine leather or protective treatment claims require verification before publishing.",
    });
  if (normalized.includes("الفلتر"))
    issues.push({
      code: "ambiguous-source-material-term",
      detail:
        "The source uses an unclear base-material term. The proposal does not guess a specific material.",
    });
  if (/\d+\s*جنيه/u.test(product.title.ar))
    issues.push({
      code: "price-embedded-in-source-title",
      detail:
        "Source title prices were translated literally and were not treated as current variant prices or discounts.",
    });
  const titleCount = product.title.ar.match(/(\d+)\s*قطع(?:ة|ه)?/u)?.[1];
  const bodyCount = body.match(/يتكون الطقم من (\d+) قطعة/u)?.[1];
  if (titleCount && bodyCount && titleCount !== bodyCount)
    issues.push({
      code: "source-piece-count-conflict",
      detail: `Title specifies ${titleCount} pieces; description specifies ${bodyCount}. Both were preserved.`,
    });
  const primaryColor = segments.find((line) =>
    /^(?:[. ]*)(?:اللون|لون الحامل|لون الساعة)\s*:/u.test(line),
  );
  if (primaryColor) {
    const raw = primaryColor
      .slice(primaryColor.indexOf(":") + 1)
      .replace(/[.\s]+$/gu, "")
      .trim();
    const bodyColor = localizeTerm("color", raw, "en");
    const candidates = termDefinitions.color.filter((term) =>
      [term.ar, ...("aliases" in term ? term.aliases : [])].some(
        (alias) =>
          /[\u0600-\u06ff]/u.test(alias) &&
          normalizeTermLookup(product.title.ar).includes(
            normalizeTermLookup(alias),
          ),
      ),
    );
    const titleColor = candidates.sort((a, b) => b.ar.length - a.ar.length)[0];
    if (
      titleColor &&
      bodyColor.canonicalId &&
      titleColor.id !== bodyColor.canonicalId
    )
      issues.push({
        code: "source-color-differs",
        detail: `Title color/model wording suggests ${titleColor.en}; source description says ${bodyColor.value}. No conflict was resolved automatically.`,
        source: primaryColor,
      });
    const attribute = product.attributes.Color;
    if (attribute) {
      const attr = localizeTerm("color", attribute, "en");
      if (
        attr.matched &&
        bodyColor.matched &&
        attr.canonicalId !== bodyColor.canonicalId
      )
        issues.push({
          code: "source-color-attribute-differs",
          detail: `Color metafield says ${attr.value}; description says ${bodyColor.value}. Both are retained.`,
        });
    }
  }
  return issues;
}

export function buildTranslationProposal(product: LocalizableProduct) {
  if (product.status !== "Active" || product.deletedAt !== null) return null;
  const sourceSegments = descriptionSegments(product.description.ar);
  const translated = sourceSegments.map((source) => ({
    source,
    ...translateSegment(source),
  }));
  const issues = [
    ...sourceIssues(product, sourceSegments),
    ...translated.flatMap((segment) => segment.issues),
  ];
  const title = titles.get(normalizeTermLookup(product.title.ar));
  if (!title)
    issues.push({
      code: "untranslated-source-title",
      detail:
        "No reviewed source-based title mapping exists. Arabic was retained for review.",
    });
  const proposedTitle = title || product.title.ar;
  const description = translated
    .map((segment) => segment.value)
    .filter(Boolean)
    .join("\n\n");
  const titleNumbers = numberTokens(product.title.ar);
  const translatedTitleNumbers = numberTokens(proposedTitle);
  const bodyNumbers = numberTokens(sourceSegments.join("\n"));
  const translatedBodyNumbers = numberTokens(description);
  if (
    JSON.stringify(titleNumbers) !== JSON.stringify(translatedTitleNumbers) ||
    JSON.stringify(bodyNumbers) !== JSON.stringify(translatedBodyNumbers)
  )
    issues.push({
      code: "numeric-content-differs",
      detail:
        "Numeric tokens differ between source and proposal; no proposal may be published before review.",
    });
  if (product.title.en.trim() || product.description.en.trim())
    issues.push({
      code: "existing-english-preserved",
      detail:
        "Existing English content is retained in the snapshot and is not overwritten by the proposal.",
    });
  const reviewStatus = "requires-review" as const;
  return {
    productId: product.id,
    handle: product.handle,
    sourceFingerprint: sourceFingerprint(product),
    original: {
      ar: { title: product.title.ar, descriptionHtml: product.description.ar },
      en: { title: product.title.en, descriptionHtml: product.description.en },
    },
    proposal: {
      title: {
        value: proposedTitle,
        locale: "en" as const,
        generated: true,
        reviewStatus,
      },
      description: {
        value: description,
        locale: "en" as const,
        format: "plain-text" as const,
        generated: true,
        reviewStatus,
      },
    },
    attributes: Object.entries(product.attributes).map(([name, value]) => ({
      ar: localizeAttribute(name, value, "ar"),
      en: localizeAttribute(name, value, "en"),
    })),
    options: product.variants.map((variant) =>
      variant.options.map((option) => ({
        ar: localizeVariantOption(option, "ar"),
        en: localizeVariantOption(option, "en"),
      })),
    ),
    evidence: translated.map(({ source, value, translated }) => ({
      source,
      translation: value,
      translated,
    })),
    review: { status: reviewStatus, publishable: false, issues },
  };
}

export function isProposalCurrent(
  proposal: Readonly<{ sourceFingerprint: string }>,
  product: LocalizableProduct,
): boolean {
  return proposal.sourceFingerprint === sourceFingerprint(product);
}
export function buildTranslationProposals(
  products: readonly LocalizableProduct[],
) {
  return products
    .map(buildTranslationProposal)
    .filter((p): p is NonNullable<typeof p> => p !== null);
}
