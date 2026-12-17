import { arabicCount } from "../../frontend/src/lib/localization/counts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ar,
  en,
  translate,
  DICTIONARY_REVIEW_STATUS,
  localizeAttribute,
  localizeTerm,
  localizeTermList,
  localizeVariantOption,
  normalizeTermLookup,
  termDefinitions,
} from "../../frontend/src/lib/localization";
import {
  buildTranslationProposal,
  descriptionSegments,
  isProposalCurrent,
  numberTokens,
  sourceFingerprint,
  type LocalizableProduct,
} from "../../migration/localization/proposal-builder";

function source(values: Partial<LocalizableProduct> = {}): LocalizableProduct {
  return {
    id: "fixture-1",
    handle: "fixture",
    status: "Active",
    deletedAt: null,
    title: { ar: "طقم مكتب فيلورا - بني - 11قطعه", en: "" },
    description: {
      ar: "<p>المادة: خشب و جلد</p><p>الأبعاد: 60cm 45cm 15cm</p>",
      en: "",
    },
    attributes: { Material: "wood; leather" },
    variants: [{ options: [{ name: "Title", value: "Default Title" }] }],
    ...values,
  };
}
const bundlePath =
  "migration/localization/proposals/active-products.en.review.json";
type Proposal = NonNullable<ReturnType<typeof buildTranslationProposal>>;
type Bundle = {
  status: string;
  publishable: boolean;
  sourceHashes: { imported: string; editorial: string | null };
  report: {
    activeProducts: number;
    untranslatedSegments: number;
    untranslatedTitles: number;
    numericDifferences: number;
  };
  proposals: Proposal[];
};
async function bundle(): Promise<Bundle> {
  return JSON.parse(await readFile(bundlePath, "utf8"));
}

test("Arabic and English dictionaries have matching keys, placeholders and no blank translations", () => {
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    assert.ok(ar[key].trim());
    assert.ok(en[key].trim());
    assert.deepEqual(ar[key].match(/\{\w+\}/g), en[key].match(/\{\w+\}/g), key);
  }
  assert.equal(DICTIONARY_REVIEW_STATUS, "requires-review");
});

test("dictionary interpolation preserves user text and requires declared parameters", () => {
  assert.equal(
    translate("en", "catalog.resultCount", { count: 47 }),
    "47 products",
  );
  assert.equal(
    translate("ar", "catalog.resultCount", { count: 0 }),
    "عدد المنتجات: 0",
  );
  assert.throws(
    () => translate("en", "forms.characterLimit"),
    /Missing translation parameter/,
  );
  assert.ok(
    translate("en", "admin.deleteConfirmation", { name: "<test>" }).includes(
      "<test>",
    ),
  );
});

test("lookup normalization handles Arabic forms without changing the original value", () => {
  const raw = "  بُنــى   ";
  const term = localizeTerm("color", raw, "en");
  assert.equal(term.value, "Brown");
  assert.equal(term.source, raw);
  assert.equal(term.canonicalId, "brown");
  assert.equal(term.reviewStatus, "requires-review");
  assert.equal(normalizeTermLookup(" COLOR "), "color");
  assert.equal(localizeTerm("color", "ذهبى", "ar").value, "ذهبي");
});

test("colors are matched as complete terms and retain meaningful distinctions", () => {
  assert.notEqual(
    localizeTerm("color", "green", "en").canonicalId,
    localizeTerm("color", "زيتي", "en").canonicalId,
  );
  assert.notEqual(
    localizeTerm("color", "brown", "en").canonicalId,
    localizeTerm("color", "بني محمر", "en").canonicalId,
  );
  assert.equal(localizeTerm("color", "wooden", "en").value, "Wood tone");
  assert.equal(localizeTerm("material", "wood", "en").value, "Wood");
  assert.equal(localizeTerm("color", "brownish", "en").matched, false);
});

test("unknown values are preserved, not mapped to guessed colors/materials", () => {
  for (const value of ["مادة غير معروفة", "rosewood-like", "__proto__"]) {
    const term = localizeTerm("material", value, "en");
    assert.equal(term.value, value);
    assert.equal(term.matched, false);
    assert.equal(term.canonicalId, null);
    assert.equal(term.reviewStatus, "requires-review");
  }
});

test("multi-value colors/materials/features translate independently with source evidence", () => {
  const material = localizeAttribute("Material", "wood; leather", "ar");
  assert.equal(material.content.value, "خشب، جلد");
  assert.deepEqual(material.source, {
    name: "Material",
    value: "wood; leather",
  });
  assert.equal(
    localizeTermList("color", "silver; black", "en").value,
    "Silver, Black",
  );
  const features = localizeAttribute(
    "Desk organizer features",
    "multiple-compartments; built-in-compartments; adjustable-dividers",
    "ar",
  );
  assert.equal(features.content.hasUnknown, false);
  assert.ok(features.content.value.includes("فواصل قابلة للتعديل"));
});

test("unknown attributes keep their original key/value instead of becoming invented specifications", () => {
  const result = localizeAttribute("Unknown", "not stated", "en");
  assert.equal(result.label.value, "Unknown");
  assert.equal(result.content.value, "not stated");
  assert.equal(result.content.hasUnknown, true);
});

test("variant option localization retains source identity and hides only the default placeholder", () => {
  const original = Object.freeze({ name: "color", value: "Gold" });
  const option = localizeVariantOption(original, "ar");
  assert.deepEqual(option.source, original);
  assert.equal(option.label.value, "اللون");
  assert.equal(option.value.value, "ذهبي");
  assert.equal(option.display, true);
  const defaultOption = localizeVariantOption(
    { name: "Title", value: "Default Title" },
    "en",
  );
  assert.equal(defaultOption.display, false);
  assert.equal(defaultOption.source.value, "Default Title");
  assert.equal(
    localizeVariantOption({ name: "Style", value: "Default Title" }, "en")
      .display,
    true,
  );
  assert.equal(
    localizeVariantOption({ name: "قطع", value: "8 قطع مع علبة مناديل" }, "en")
      .value.value,
    "8 pieces with tissue box holder",
  );
});

test("component option labels do not turn a component into a new sellable product or add functionality", () => {
  const result = localizeVariantOption(
    { name: "Style", value: "سومانه" },
    "en",
  );
  assert.equal(result.value.value, "Desk pad");
  assert.equal("productId" in result, false);
  assert.equal(
    localizeVariantOption(
      { name: "Style", value: "مسند للكتابه و ماوس باد" },
      "en",
    ).value.value,
    "Writing pad and mouse pad",
  );
});

test("glossary canonical labels round trip consistently in Arabic and English", () => {
  for (const [kind, definitions] of Object.entries(termDefinitions))
    for (const definition of definitions) {
      for (const locale of ["ar", "en"] as const) {
        const term = localizeTerm(
          kind as keyof typeof termDefinitions,
          definition[locale],
          locale,
        );
        assert.equal(term.canonicalId, definition.id);
        assert.equal(term.value, definition[locale]);
      }
    }
});

test("product proposal generation preserves exact Arabic HTML, whitespace and existing English without mutation", () => {
  const p = source({
    title: { ar: "  طقم مكتب فيلورا - بني - 11قطعه  ", en: "Existing English" },
    description: {
      ar: '<p dir="rtl">المادة: خشب و جلد</p>\n',
      en: "Existing description",
    },
  });
  const before = JSON.stringify(p);
  const proposal = buildTranslationProposal(p)!;
  assert.equal(JSON.stringify(p), before);
  assert.equal(proposal.original.ar.title, p.title.ar);
  assert.equal(proposal.original.ar.descriptionHtml, p.description.ar);
  assert.equal(proposal.original.en.title, "Existing English");
  assert.equal(proposal.proposal.title.reviewStatus, "requires-review");
  assert.equal(proposal.review.publishable, false);
  assert.ok(
    proposal.review.issues.some(
      (issue) => issue.code === "existing-english-preserved",
    ),
  );
});

test("Hidden and soft-deleted products receive no generated proposal", () => {
  assert.equal(buildTranslationProposal(source({ status: "Hidden" })), null);
  assert.equal(
    buildTranslationProposal(source({ deletedAt: "2026-12-01" })),
    null,
  );
});

test("missing dimensions and weights remain unspecified and unknown text triggers explicit review", () => {
  const p = source({
    description: {
      ar: "<p>وزن القطعة:</p><p>الأبعاد:</p><p>عبارة غير موجودة في قاموس الترجمة</p>",
      en: "",
    },
  });
  const proposal = buildTranslationProposal(p)!;
  assert.ok(
    proposal.proposal.description.value.includes(
      "Item weight: not provided in source",
    ),
  );
  assert.ok(
    proposal.proposal.description.value.includes(
      "Dimensions: not provided in source",
    ),
  );
  assert.ok(
    proposal.review.issues.some(
      (i) => i.code === "untranslated-source-segment",
    ),
  );
  assert.doesNotMatch(proposal.proposal.description.value, /\d+\s*kg/);
});

test("source fingerprints detect title, description, attributes and option changes", () => {
  const p = source();
  const proposal = buildTranslationProposal(p)!;
  assert.equal(isProposalCurrent(proposal, p), true);
  for (const changed of [
    source({ title: { ar: "عنوان مختلف", en: "" } }),
    source({ description: { ar: "نص مختلف", en: "" } }),
    source({ attributes: { Material: "glass" } }),
    source({ variants: [{ options: [{ name: "Color", value: "Silver" }] }] }),
  ])
    assert.equal(isProposalCurrent(proposal, changed), false);
  assert.equal(sourceFingerprint(p), sourceFingerprint(structuredClone(p)));
  assert.equal(proposal.review.publishable, false); // Source match is not approval.
});

test("the prepared bundle contains exactly 47 complete generated title/description proposals requiring review", async () => {
  const data = await bundle();
  assert.equal(data.proposals.length, 47);
  assert.equal(new Set(data.proposals.map((p) => p.productId)).size, 47);
  assert.equal(data.report.activeProducts, 47);
  assert.equal(data.status, "requires-review");
  assert.equal(data.publishable, false);
  assert.equal(data.report.untranslatedSegments, 0);
  assert.equal(data.report.untranslatedTitles, 0);
  assert.equal(data.report.numericDifferences, 0);
  for (const p of data.proposals) {
    assert.ok(p.proposal.title.value.trim());
    assert.ok(p.proposal.description.value.trim());
    assert.equal(p.proposal.title.generated, true);
    assert.equal(p.proposal.description.generated, true);
    assert.equal(p.proposal.title.reviewStatus, "requires-review");
    assert.equal(p.proposal.description.reviewStatus, "requires-review");
    assert.equal(p.review.publishable, false);
    assert.doesNotMatch(p.proposal.title.value, /[\u0600-\u06ff]/u);
    assert.doesNotMatch(p.proposal.description.value, /[\u0600-\u06ff]/u);
  }
});

test("every description segment is accounted for, with unchanged numeric tokens and original source evidence", async () => {
  for (const p of (await bundle()).proposals) {
    assert.deepEqual(
      p.evidence.map((e) => e.source),
      descriptionSegments(p.original.ar.descriptionHtml),
    );
    assert.ok(p.evidence.every((e) => e.translated));
    assert.deepEqual(
      numberTokens(p.proposal.title.value),
      numberTokens(p.original.ar.title),
    );
    assert.deepEqual(
      numberTokens(p.proposal.description.value),
      numberTokens(p.evidence.map((e) => e.source).join("\n")),
    );
    const reconstructed = source({
      id: p.productId,
      handle: p.handle,
      title: { ar: p.original.ar.title, en: p.original.en.title },
      description: {
        ar: p.original.ar.descriptionHtml,
        en: p.original.en.descriptionHtml,
      },
      attributes: Object.fromEntries(
        p.attributes.map((a) => [a.ar.source.name, a.ar.source.value]),
      ),
      variants: p.options.map((options) => ({
        options: options.map((option) => option.ar.source),
      })),
    });
    assert.equal(isProposalCurrent(p, reconstructed), true);
  }
});

test("source color/count disagreements and omitted source fields remain visible for human review", async () => {
  const proposals = (await bundle()).proposals;
  const count = proposals.filter((p) =>
    p.review.issues.some((i) => i.code === "source-piece-count-conflict"),
  );
  assert.equal(count.length, 2);
  for (const p of count) {
    assert.ok(p.proposal.description.value.includes("11 pieces"));
    assert.match(p.proposal.title.value, /14|12/);
  }
  const color = proposals.find(
    (p) => p.original.ar.title === "ستاند كريستال-ساعة دياموند باللون الفضي",
  )!;
  assert.ok(color.proposal.title.value.includes("Silver"));
  assert.ok(color.proposal.description.value.includes("Clock color: Gold"));
  assert.ok(color.review.issues.some((i) => i.code === "source-color-differs"));
  const unit = proposals.find((p) =>
    p.review.issues.some((i) => i.code === "missing-weight-unit"),
  )!;
  assert.ok(unit.proposal.description.value.includes("10 (unit not provided)"));
});

test("review artifacts exclude private import columns and do not approve source marketing or customization claims", async () => {
  const data = await bundle();
  const serialized = JSON.stringify(data);
  for (const forbidden of [
    "Cost per item",
    "Variant SKU",
    "Variant Inventory Qty",
    '"sourceRows"',
    '"approved":true',
  ])
    assert.ok(!serialized.includes(forbidden));
  assert.ok(
    data.proposals.some((p) =>
      p.review.issues.some(
        (i) => i.code === "source-origin-claim-needs-verification",
      ),
    ),
  );
  assert.ok(
    data.proposals.some((p) =>
      p.review.issues.some(
        (i) => i.code === "source-customization-claim-needs-review",
      ),
    ),
  );
  assert.ok(!serialized.includes('"customization":{"enabled":true'));
});

test("Arabic counts use the form each number takes", () => {
  const counted = [0, 1, 2, 3, 10, 11, 35, 99, 100, 101, 103, 111].map((n) =>
    arabicCount(n, "order"),
  );
  assert.deepEqual(counted, [
    "0 طلب",
    "طلب واحد",
    "طلبان",
    "3 طلبات",
    "10 طلبات",
    "11 طلبًا",
    "35 طلبًا",
    "99 طلبًا",
    "100 طلب",
    "101 طلب",
    "103 طلبات",
    "111 طلبًا",
  ]);
});
