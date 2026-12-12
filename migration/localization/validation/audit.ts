import { parse } from "csv-parse/sync";
import { load } from "cheerio";
import {
  sourceFingerprint,
  type LocalizableProduct,
  type buildTranslationProposal,
  numberTokens,
} from "../proposal-builder";
import { evidenceCorrections } from "./corrections";

type Proposal = NonNullable<ReturnType<typeof buildTranslationProposal>>;
export type ReviewBundle = {
  schemaVersion: number;
  status: string;
  publishable: boolean;
  sourceHashes: { imported: string; editorial: string | null };
  report: Record<string, unknown>;
  proposals: Proposal[];
};
export type AuditableProduct = Omit<LocalizableProduct, "variants"> & {
  category: string;
  type: string;
  variants: readonly (LocalizableProduct["variants"][number] & {
    price: number;
  })[];
};
type Row = Record<string, string>;
export type SourceAuditRecord = {
  productId: string;
  handle: string;
  title: string;
  shopifyRecord: number;
  checks: Record<
    "title" | "description" | "options" | "attributes" | "prices",
    boolean
  >;
  category: {
    current: string;
    sourceType: string;
    shopifyTaxonomy: string;
    suggested: string | null;
    basis: string;
    applyToLive: boolean;
  };
  sourceVendor: string;
  colors: {
    title: string;
    body: string[];
    metafield: string;
    options: string[];
  };
  materials: { metafield: string; body: string[] };
  dimensions: {
    body: string[];
    established: boolean;
    purpose: null;
    packed: { length: string; width: string; height: string; unit: string }[];
  };
  pieceCounts: {
    title: string | null;
    explicitBody: string | null;
    listedComponentsDoNotEstablishAPieceTotal: boolean;
  };
  variants: {
    record: number;
    options: { name: string; value: string }[];
    price: number;
    weight: ReturnType<typeof sourceWeight>;
  }[];
  reviewStatus: string;
  applied: boolean;
};

function plain(html: string) {
  const $ = load(html, undefined, false);
  $("script,style,iframe,object,template,noscript").remove();
  return $.root().text().replace(/\s+/gu, " ").trim();
}
function variantRows(rows: readonly Row[]) {
  return rows.filter((row) =>
    [
      "Variant Price",
      "Variant SKU",
      "Variant Inventory Tracker",
      "Variant Inventory Qty",
      "Option1 Value",
      "Option2 Value",
      "Option3 Value",
    ].some((column) => row[column]?.trim()),
  );
}
function variantOptions(row: Row, rows: readonly Row[]) {
  return [1, 2, 3]
    .filter((n) => row[`Option${n} Value`])
    .map((n) => ({
      name:
        rows.find((r) => r[`Option${n} Name`])?.[`Option${n} Name`] ||
        `Option ${n}`,
      value: row[`Option${n} Value`],
    }));
}

/** Variant Grams is always grams; Weight Unit is the source display unit. */
export function sourceWeight(row: Readonly<Record<string, string>>) {
  const raw = row["Variant Grams"]?.trim();
  const grams = raw ? Number(raw) : NaN;
  if (!Number.isFinite(grams) || grams <= 0)
    return { status: "not-established" as const, grams: null, display: null };
  const unit = row["Variant Weight Unit"]?.trim();
  return {
    status: "recorded-variant-weight" as const,
    grams,
    display:
      unit === "kg"
        ? `${grams / 1000} kg`
        : unit === "g"
          ? `${grams} g`
          : `${grams} g`,
  };
}

function categoryEvidence(type: string, title: string) {
  const normalized = type
    .trim()
    .toLowerCase()
    .replace(/[ _-]+/g, "");
  if (["deskset", "desksets"].includes(normalized))
    return {
      suggested: "office-sets",
      basis: "Shopify Type explicitly identifies a desk set",
    };
  if (["diamondcrystalclockset", "diamondcrystalclock"].includes(normalized))
    return {
      suggested: "crystal",
      basis: "Shopify Type explicitly identifies a crystal clock/stand",
    };
  if (
    ["tissueorganizer", "sweetsbox", "nametag", "calendar"].includes(normalized)
  )
    return {
      suggested: "accessories",
      basis: "Shopify Type identifies an individual office accessory",
    };
  if (!normalized && /^(?:حامل النتيجة|حامل اسم|حامل الاسم)/u.test(title))
    return {
      suggested: "accessories",
      basis:
        "Exact Arabic title identifies an individual calendar/nameplate holder within the approved Office Accessories taxonomy",
    };
  return {
    suggested: null,
    basis:
      "Insufficient source classification; do not infer collection membership from tags",
  };
}

export function auditAndRevise(
  csv: string,
  products: readonly AuditableProduct[],
  bundle: ReviewBundle,
) {
  const rows = parse(csv, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  }) as Row[];
  const groups = new Map<string, { row: Row; record: number }[]>();
  rows.forEach((row, index) => {
    const group = groups.get(row.Handle) || [];
    group.push({ row, record: index + 2 });
    groups.set(row.Handle, group);
  });
  const current = new Map(products.map((product) => [product.id, product]));
  const revised = structuredClone(bundle);
  const ledger: SourceAuditRecord[] = [];
  const corrections: {
    productId: string;
    id: string;
    field: string;
    source: string;
    before: string;
    after: string;
    reason: string;
    csvRecord: number;
  }[] = [];
  for (const proposal of revised.proposals) {
    const product = current.get(proposal.productId);
    if (!product || product.status !== "Active" || product.deletedAt !== null)
      throw new Error(
        `Proposal is no longer an Active product: ${proposal.productId}`,
      );
    if (proposal.sourceFingerprint !== sourceFingerprint(product))
      throw new Error(`Proposal source is stale: ${proposal.productId}`);
    const group = groups.get(proposal.handle) || [];
    const source = group.find(({ row }) => row.Title);
    if (!source)
      throw new Error(`Shopify source product not found: ${proposal.handle}`);
    const sourceRows = group.map((item) => item.row);
    const variants = variantRows(sourceRows);
    const rawOptions = variants.map((row) => variantOptions(row, sourceRows));
    const importedOptions = product.variants.map((variant) => variant.options);
    const proposedOptions = proposal.options.map((options) =>
      options.map((option) => option.en.source),
    );
    const get = (column: string) =>
      sourceRows.find((row) => row[column]?.trim())?.[column] || "";
    const sourceAttributeNames = {
      Color: "Color (product.metafields.shopify.color-pattern)",
      Material: "Material (product.metafields.shopify.material)",
      "Desk organizer features":
        "Desk organizer features (product.metafields.shopify.desk-organizer-features)",
    } as const;
    const sourceAttributes = Object.fromEntries(
      Object.entries(sourceAttributeNames)
        .map(([key, column]) => [key, get(column)])
        .filter(([, value]) => value.trim()),
    );
    const orderedAttributes = (attributes: Readonly<Record<string, string>>) =>
      Object.entries(attributes).sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      );
    const checks = {
      title: proposal.original.ar.title === source.row.Title,
      description:
        plain(proposal.original.ar.descriptionHtml) ===
        plain(source.row["Body (HTML)"]),
      options:
        JSON.stringify(rawOptions) === JSON.stringify(importedOptions) &&
        JSON.stringify(rawOptions) === JSON.stringify(proposedOptions),
      attributes:
        JSON.stringify(orderedAttributes(product.attributes)) ===
        JSON.stringify(orderedAttributes(sourceAttributes)),
      prices:
        JSON.stringify(variants.map((row) => Number(row["Variant Price"]))) ===
        JSON.stringify(product.variants.map((v) => v.price)),
    };
    if (Object.values(checks).some((value) => !value))
      throw new Error(
        `Source comparison needs separate investigation: ${proposal.productId} ${JSON.stringify(checks)}`,
      );
    for (const evidence of proposal.evidence) {
      for (const rule of evidenceCorrections) {
        if (
          rule.source.test(evidence.source) &&
          evidence.translation === rule.before
        ) {
          corrections.push({
            productId: proposal.productId,
            id: rule.id,
            field: "description",
            source: evidence.source,
            before: evidence.translation,
            after: rule.after,
            reason: rule.reason,
            csvRecord: source.record,
          });
          evidence.translation = rule.after;
        }
      }
      // A missing prose unit is resolvable here only because the same full-set
      // variant explicitly records 10000 grams and the display unit kg.
      if (
        evidence.translation ===
          "Set weight: 10 (unit not provided). Color: Black" &&
        variants.length === 1 &&
        variants[0]["Variant Weight Unit"] === "kg" &&
        Number(variants[0]["Variant Grams"]) === 10000
      ) {
        const before = evidence.translation;
        evidence.translation = "Set weight: 10 kg. Color: Black";
        corrections.push({
          productId: proposal.productId,
          id: "CSV-UNIT-01",
          field: "description",
          source: evidence.source,
          before,
          after: evidence.translation,
          reason:
            "Same Shopify full-set variant records 10000 grams with kg display unit, corroborating the prose value 10 without guessing a component weight.",
          csvRecord: source.record,
        });
        proposal.review.issues = proposal.review.issues.filter(
          (issue) => issue.code !== "missing-weight-unit",
        );
      }
    }
    if (
      /بالقلمين/u.test(proposal.original.ar.title) &&
      proposal.proposal.title.value.includes("with Both Pens")
    ) {
      const before = proposal.proposal.title.value;
      proposal.proposal.title.value = before.replace(
        "with Both Pens",
        "with Two Pens",
      );
      corrections.push({
        productId: proposal.productId,
        id: "EN-TITLE-01",
        field: "title",
        source: proposal.original.ar.title,
        before,
        after: proposal.proposal.title.value,
        reason:
          "بالقلمين explicitly means with the two pens; use an idiomatic English count without changing included items.",
        csvRecord: source.record,
      });
    }
    proposal.proposal.description.value = proposal.evidence
      .map((item) => item.translation)
      .filter(Boolean)
      .join("\n\n");
    if (
      JSON.stringify(numberTokens(proposal.proposal.title.value)) !==
        JSON.stringify(numberTokens(proposal.original.ar.title)) ||
      JSON.stringify(numberTokens(proposal.proposal.description.value)) !==
        JSON.stringify(
          numberTokens(proposal.evidence.map((item) => item.source).join("\n")),
        )
    )
      throw new Error(
        `A correction changed source numeric content: ${proposal.productId}`,
      );
    const classification = categoryEvidence(get("Type"), source.row.Title);
    ledger.push({
      productId: product.id,
      handle: product.handle,
      title: proposal.original.ar.title,
      shopifyRecord: source.record,
      checks,
      category: {
        current: product.category,
        sourceType: get("Type"),
        shopifyTaxonomy: get("Product Category"),
        ...classification,
        applyToLive: false,
      },
      sourceVendor: get("Vendor"),
      colors: {
        title: source.row.Title,
        body: proposal.evidence
          .filter((item) =>
            /^(?:[. ]*)(?:اللون|لون الحامل|لون الساعة)\s*:/u.test(item.source),
          )
          .map((item) => item.source),
        metafield: get(sourceAttributeNames.Color),
        options: rawOptions
          .flat()
          .filter((option) => /^colou?r$/i.test(option.name))
          .map((option) => option.value),
      },
      materials: {
        metafield: get(sourceAttributeNames.Material),
        body: proposal.evidence
          .filter((item) => /^[. ]*المادة\s*:/u.test(item.source))
          .map((item) => item.source),
      },
      dimensions: {
        body: proposal.evidence
          .filter((item) => /(?:الأبعاد|الابعاد)/u.test(item.source))
          .map((item) => item.source),
        established: proposal.evidence.some(
          (item) =>
            /(?:الأبعاد|الابعاد)/u.test(item.source) &&
            /\d[\d.\s*×xcm]*cm/iu.test(item.source),
        ),
        purpose: null,
        packed: variants.map((row) => ({
          length: row["Variant Packed Length"] || "",
          width: row["Variant Packed Width"] || "",
          height: row["Variant Packed Height"] || "",
          unit: row["Variant Packed Dimension Unit"] || "",
        })),
      },
      pieceCounts: {
        title:
          proposal.original.ar.title.match(/(\d+)\s*قطع(?:ة|ه)?/u)?.[1] || null,
        explicitBody:
          proposal.original.ar.descriptionHtml.match(
            /يتكون الطقم من (\d+) قطعة/u,
          )?.[1] || null,
        listedComponentsDoNotEstablishAPieceTotal: true,
      },
      variants: variants.map((row, index) => ({
        record: group.find((item) => item.row === row)!.record,
        options: rawOptions[index],
        price: Number(row["Variant Price"]),
        weight: sourceWeight(row),
      })),
      reviewStatus: "requires-review",
      applied: false,
    });
  }
  const activeProducts = products.filter(
    (p) => p.status === "Active" && p.deletedAt === null,
  );
  if (
    activeProducts.length !== ledger.length ||
    activeProducts.some((p) => !ledger.some((item) => item.productId === p.id))
  )
    throw new Error("The review bundle no longer covers every Active product.");
  return {
    revised,
    ledger,
    corrections,
    summary: {
      productsChecked: ledger.length,
      sourceRecords: rows.length,
      activeVariantsChecked: ledger.reduce(
        (n, item) => n + item.variants.length,
        0,
      ),
      allSourceChecksPass: ledger.every((item) =>
        Object.values(item.checks).every(Boolean),
      ),
      correctionOccurrences: corrections.length,
      productsWithCorrections: new Set(corrections.map((c) => c.productId))
        .size,
      categorySuggestions: ledger.filter(
        (item) =>
          item.category.suggested &&
          item.category.suggested !== item.category.current,
      ).length,
      liveWrites: 0,
    },
  };
}
