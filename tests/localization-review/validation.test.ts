import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildTranslationProposal,
  numberTokens,
} from "../../migration/localization/proposal-builder";
import {
  auditAndRevise,
  sourceWeight,
  type AuditableProduct,
  type ReviewBundle,
} from "../../migration/localization/validation/audit";
import { missingSpecificationsReport } from "../../migration/localization/validation/report";

function fixture(
  options: {
    body?: string;
    grams?: string;
    unit?: string;
    price?: number;
    title?: string;
    type?: string;
    category?: string;
    vendor?: string;
  } = {},
) {
  const product: AuditableProduct = {
    id: "review-fixture",
    handle: "review-fixture",
    status: "Active",
    deletedAt: null,
    title: { ar: options.title || "طقم مكتب فيلورا - بني - 11قطعه", en: "" },
    description: {
      ar: options.body || "<p>طقم مكتب كامل</p>\n<p>حامل قلمين معدن</p>",
      en: "",
    },
    attributes: {},
    category: options.category || "office-sets",
    type: options.type ?? "deskset",
    variants: [
      {
        price: options.price ?? 100,
        options: [{ name: "Title", value: "Default Title" }],
      },
    ],
  };
  const row = {
    Handle: product.handle,
    Title: product.title.ar,
    "Body (HTML)": product.description.ar,
    Type: product.type,
    Vendor: options.vendor || "Kent Fine Touch",
    "Product Category": "Office Supplies",
    "Option1 Name": "Title",
    "Option1 Value": "Default Title",
    "Variant Price": String(product.variants[0].price),
    "Variant Grams": options.grams ?? "10000.0",
    "Variant Weight Unit": options.unit || "kg",
    "Cost per item": "private-cost-value",
  };
  const csv = (values: Record<string, string>) =>
    [
      Object.keys(values).map(quote).join(","),
      Object.values(values).map(quote).join(","),
    ].join("\n");
  const proposal = buildTranslationProposal(product)!;
  const bundle: ReviewBundle = {
    schemaVersion: 1,
    status: "requires-review",
    publishable: false,
    sourceHashes: { imported: "fixture", editorial: null },
    report: {},
    proposals: [proposal],
  };
  return { product, row, csv: csv(row), makeCsv: csv, bundle };
}
function quote(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}
async function reviewed() {
  return JSON.parse(
    await readFile(
      "migration/localization/proposals/active-products.en.validated-review.json",
      "utf8",
    ),
  );
}

test("multiline UTF-8 source validation corrects pens-versus-holder material without mutating inputs", () => {
  const f = fixture();
  const before = JSON.stringify(f);
  const result = auditAndRevise(f.csv, [f.product], f.bundle);
  assert.equal(JSON.stringify(f), before);
  assert.equal(result.summary.allSourceChecksPass, true);
  assert.equal(
    result.revised.proposals[0].proposal.description.value.includes(
      "Holder for two metal pens",
    ),
    true,
  );
  assert.equal(
    result.revised.proposals[0].proposal.description.value.includes(
      "Metal dual pen holder",
    ),
    false,
  );
  assert.equal(result.corrections[0].id, "EN-01");
});

test("the source unit is interpreted correctly: 10000 grams with kg display is 10 kg, not 10000 kg", () => {
  assert.deepEqual(
    sourceWeight({ "Variant Grams": "10000.0", "Variant Weight Unit": "kg" }),
    { status: "recorded-variant-weight", grams: 10000, display: "10 kg" },
  );
  assert.equal(
    sourceWeight({ "Variant Grams": "700.0", "Variant Weight Unit": "g" })
      .display,
    "700 g",
  );
  for (const grams of ["0.0", "", "-1", "NaN"])
    assert.equal(
      sourceWeight({ "Variant Grams": grams, "Variant Weight Unit": "kg" })
        .grams,
      null,
    );
});

test("a missing prose unit is corrected only when the same variant unambiguously corroborates it", () => {
  const f = fixture({ body: "<p>وزن الطقم: 10 . اللون: أسود</p>" });
  const confirmed = auditAndRevise(f.csv, [f.product], f.bundle);
  assert.match(
    confirmed.revised.proposals[0].proposal.description.value,
    /10 kg/,
  );
  assert.ok(confirmed.corrections.some((c) => c.id === "CSV-UNIT-01"));
  const missing = fixture({ body: f.product.description.ar, grams: "0.0" });
  assert.match(
    auditAndRevise(missing.csv, [missing.product], missing.bundle).revised
      .proposals[0].proposal.description.value,
    /unit not provided/,
  );
});

test("source corrections never guess transparency or a precious-metal coating process", () => {
  const f = fixture({
    body: "<p>كما تم اضافة منظم اقلام نقي لضمان الفخامة والعملية لمكتبكم .</p><p>المادة: المعدن المطلي</p>",
  });
  const description = auditAndRevise(f.csv, [f.product], f.bundle).revised
    .proposals[0].proposal.description.value;
  assert.doesNotMatch(description, /clear pen organizer/);
  assert.match(description, /described in the source as pure/);
  assert.match(description, /Material: Coated metal/);
  assert.doesNotMatch(description, /Material: Plated metal/);
});

test("unmatched or stale source text cannot be silently corrected or approved", () => {
  const f = fixture();
  assert.throws(
    () =>
      auditAndRevise(
        f.makeCsv({ ...f.row, Title: "عنوان مختلف" }),
        [f.product],
        f.bundle,
      ),
    /Source comparison/,
  );
  assert.throws(
    () =>
      auditAndRevise(
        f.makeCsv({ ...f.row, "Body (HTML)": "<p>نص مختلف</p>" }),
        [f.product],
        f.bundle,
      ),
    /Source comparison/,
  );
  assert.throws(
    () =>
      auditAndRevise(
        f.csv,
        [{ ...f.product, title: { ar: "عنوان مختلف", en: "" } }],
        f.bundle,
      ),
    /stale/,
  );
});

test("current Hidden/deleted products and incomplete Active coverage fail the review", () => {
  const f = fixture();
  assert.throws(
    () => auditAndRevise(f.csv, [{ ...f.product, status: "Hidden" }], f.bundle),
    /no longer an Active/,
  );
  assert.throws(
    () =>
      auditAndRevise(
        f.csv,
        [{ ...f.product, deletedAt: "2026-12-01" }],
        f.bundle,
      ),
    /no longer an Active/,
  );
  assert.throws(
    () =>
      auditAndRevise(
        f.csv,
        [f.product, { ...f.product, id: "unreviewed-active" }],
        f.bundle,
      ),
    /covers every Active/,
  );
});

test("actual Shopify variant prices and option combinations are verified without SKU identity", () => {
  const f = fixture();
  assert.throws(
    () =>
      auditAndRevise(
        f.makeCsv({ ...f.row, "Variant Price": "999" }),
        [f.product],
        f.bundle,
      ),
    /Source comparison/,
  );
  assert.throws(
    () =>
      auditAndRevise(
        f.makeCsv({ ...f.row, "Option1 Value": "Other" }),
        [f.product],
        f.bundle,
      ),
    /Source comparison/,
  );
});

test("clear Office Accessories classification is proposed without changing live categories or inventing collections", () => {
  const f = fixture({
    type: "",
    category: "review",
    title: "حامل اسم هاند ميد فاخر - ذهبي",
    vendor: "Kent Fine Touch",
  });
  const result = auditAndRevise(f.csv, [f.product], f.bundle);
  assert.equal(result.ledger[0].category.suggested, "accessories");
  assert.equal(result.ledger[0].category.current, "review");
  assert.equal(result.ledger[0].category.applyToLive, false);
  assert.equal(result.summary.categorySuggestions, 1);
  assert.equal(f.product.category, "review");
});

test("supplier identity is preserved and private source columns are not exported", () => {
  const f = fixture({ vendor: "IBISStore" });
  const result = auditAndRevise(f.csv, [f.product], f.bundle);
  assert.equal(result.ledger[0].sourceVendor, "IBISStore");
  assert.ok(!JSON.stringify(result).includes("private-cost-value"));
  assert.ok(!JSON.stringify(result).includes("Cost per item"));
});

test("all 47 products and 52 Active variants were source-checked, and generated translations remain unapproved", async () => {
  const data = await reviewed();
  assert.equal(data.proposals.length, 47);
  assert.equal(data.validation.productsChecked, 47);
  assert.equal(data.validation.activeVariantsChecked, 52);
  assert.equal(data.validation.sourceRecords, 1334);
  assert.equal(data.validation.allSourceChecksPass, true);
  assert.equal(data.validation.liveWrites, 0);
  assert.equal(data.publishable, false);
  for (const p of data.proposals) {
    assert.equal(p.review.status, "requires-review");
    assert.equal(p.review.publishable, false);
    assert.equal(p.proposal.title.reviewStatus, "requires-review");
    assert.equal(p.proposal.description.reviewStatus, "requires-review");
  }
  for (const record of data.validation.products)
    assert.ok(Object.values(record.checks).every(Boolean));
});

test("the new proposal revision retains every original source field and all numeric tokens", async () => {
  const original = JSON.parse(
    await readFile(
      "migration/localization/proposals/active-products.en.review.json",
      "utf8",
    ),
  );
  const latest = await reviewed();
  for (const p of latest.proposals) {
    const before = original.proposals.find(
      (item: { productId: string }) => item.productId === p.productId,
    );
    assert.deepEqual(p.original, before.original);
    assert.equal(p.sourceFingerprint, before.sourceFingerprint);
    assert.deepEqual(p.options, before.options);
    assert.deepEqual(p.attributes, before.attributes);
    assert.deepEqual(
      numberTokens(p.proposal.title.value),
      numberTokens(p.original.ar.title),
    );
    assert.deepEqual(
      numberTokens(p.proposal.description.value),
      numberTokens(
        p.evidence.map((item: { source: string }) => item.source).join("\n"),
      ),
    );
  }
});

test("source contradictions remain visible rather than being fixed by unsupported guesses", async () => {
  const data = await reviewed();
  const byRef = (ref: string) => {
    const record = data.validation.products.find(
      (r: { reviewRef: string }) => r.reviewRef === ref,
    );
    return data.proposals.find(
      (p: { productId: string }) => p.productId === record.productId,
    );
  };
  assert.match(byRef("P24").proposal.title.value, /14 Pieces/);
  assert.match(byRef("P24").proposal.description.value, /11 pieces/);
  assert.match(byRef("P36").proposal.title.value, /Silver/);
  assert.match(byRef("P36").proposal.description.value, /Clock color: Gold/);
  assert.match(
    byRef("P12").proposal.description.value,
    /Type: Tissue box holder/,
  );
});

test("missing specifications are not filled from a similar product, set weight or zero Shopify weights", async () => {
  const data = await reviewed();
  assert.equal(
    data.validation.products.filter(
      (r: { dimensions: { established: boolean } }) =>
        !r.dimensions.established,
    ).length,
    20,
  );
  assert.equal(
    data.validation.products.filter(
      (r: { variants: { weight: { grams: number | null } }[] }) =>
        r.variants.every((v) => v.weight.grams === null),
    ).length,
    16,
  );
  const black = data.proposals.find(
    (p: { productId: string }) => p.productId === "prd_d90b243a58ce64222ad3",
  );
  assert.match(black.proposal.description.value, /Set weight: 10 kg/);
  assert.match(
    black.proposal.description.value,
    /Item weight: not provided in source/,
  );
});

test("the owner missing-specification report is Arabic and includes only items needing information", async () => {
  const data = await reviewed();
  const report = missingSpecificationsReport(data.validation.products);
  assert.match(report, /بيانات تحتاج قياسًا/);
  assert.match(report, /أبعاد غير مثبتة/);
  assert.ok(report.includes("P08"));
  assert.ok(!report.includes("| P01 |"));
  assert.ok(!report.includes("productsChecked"));
});
