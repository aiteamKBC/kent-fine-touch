import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  auditAndRevise,
  type AuditableProduct,
  type ReviewBundle,
} from "./audit";

const root = process.cwd();
const inputFiles = {
  csv: "migration/shopify/products_export_1.csv",
  imported: "database/local/imported.json",
  editorial: "database/local/editorial.json",
  previous: "migration/localization/proposals/active-products.en.review.json",
};
const inputs: Record<string, string> = Object.fromEntries(
  await Promise.all(
    Object.entries(inputFiles).map(async ([key, file]) => [
      key,
      await readFile(path.join(root, file), "utf8"),
    ]),
  ),
);
const imported = JSON.parse(inputs.imported) as {
  products: AuditableProduct[];
};
const editorial = JSON.parse(inputs.editorial) as {
  overrides: Record<string, AuditableProduct>;
};
const merged = new Map(
  imported.products.map((product) => [product.id, product]),
);
Object.values(editorial.overrides).forEach((product) =>
  merged.set(product.id, product),
);
const bundle = JSON.parse(inputs.previous) as ReviewBundle;
const result = auditAndRevise(inputs.csv, [...merged.values()], bundle);
const sourceHashes = Object.fromEntries(
  Object.entries(inputs).map(([key, content]) => [
    key,
    createHash("sha256").update(content).digest("hex"),
  ]),
);
const ledger = result.ledger.map((record, index) => ({
  reviewRef: `P${String(index + 1).padStart(2, "0")}`,
  ...record,
}));
const issues = result.revised.proposals.flatMap(
  (proposal) => proposal.review.issues,
);
const corrected = {
  ...result.revised,
  schemaVersion: 2,
  report: {
    ...result.revised.report,
    issueCounts: Object.fromEntries(
      [...new Set(issues.map((issue) => issue.code))].map((code) => [
        code,
        issues.filter((issue) => issue.code === code).length,
      ]),
    ),
  },
  validation: {
    status: "source-checked-owner-decisions-pending",
    sourceHashes,
    ...result.summary,
    products: ledger,
    corrections: result.corrections,
  },
};
// Remain read-only toward every input, including the original proposal bundle.
for (const [key, file] of Object.entries(inputFiles))
  if ((await readFile(path.join(root, file), "utf8")) !== inputs[key])
    throw new Error(
      `Concurrent change detected in ${file}; rerun from a fresh snapshot.`,
    );
const output = path.join(
  root,
  "migration/localization/proposals/active-products.en.validated-review.json",
);
await writeFile(output, JSON.stringify(corrected, null, 2) + "\n", {
  flag: "wx",
});
console.log(
  JSON.stringify(
    {
      output: path.relative(root, output),
      ...result.summary,
      correctionTypes: [
        ...new Set(result.corrections.map((correction) => correction.id)),
      ],
      missingDimensions: ledger.filter(
        (record) => !record.dimensions.established,
      ).length,
      unestablishedVariantWeight: ledger.filter((record) =>
        record.variants.every((variant) => variant.weight.grams === null),
      ).length,
    },
    null,
    2,
  ),
);
