import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  buildTranslationProposals,
  type LocalizableProduct,
} from "./proposal-builder";

const root = process.cwd();
const importedFile = path.join(root, "database/local/imported.json");
const editorialFile = path.join(root, "database/local/editorial.json");
const importedRaw = await readFile(importedFile, "utf8");
const editorialRaw = await readFile(editorialFile, "utf8").catch(
  (error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  },
);
const products = JSON.parse(importedRaw) as { products: LocalizableProduct[] };
const editorial = editorialRaw
  ? (JSON.parse(editorialRaw) as {
      overrides: Record<string, LocalizableProduct>;
    })
  : { overrides: {} };
const merged = new Map(
  products.products.map((product) => [product.id, product]),
);
Object.values(editorial.overrides).forEach((product) =>
  merged.set(product.id, product),
);
const proposals = buildTranslationProposals([...merged.values()]);
const hashes = {
  imported: createHash("sha256").update(importedRaw).digest("hex"),
  editorial: editorialRaw
    ? createHash("sha256").update(editorialRaw).digest("hex")
    : null,
};
const issues = proposals.flatMap((p) => p.review.issues);
const report = {
  activeProducts: proposals.length,
  generatedTitles: proposals.length,
  generatedDescriptions: proposals.length,
  reviewRequired: proposals.length,
  untranslatedSegments: issues.filter(
    (i) => i.code === "untranslated-source-segment",
  ).length,
  untranslatedTitles: issues.filter(
    (i) => i.code === "untranslated-source-title",
  ).length,
  numericDifferences: issues.filter((i) => i.code === "numeric-content-differs")
    .length,
  issueCounts: Object.fromEntries(
    [...new Set(issues.map((i) => i.code))].map((code) => [
      code,
      issues.filter((i) => i.code === code).length,
    ]),
  ),
};
if (
  report.untranslatedSegments ||
  report.untranslatedTitles ||
  report.numericDifferences
) {
  console.log(
    JSON.stringify(
      {
        report,
        unresolved: proposals
          .filter((p) =>
            p.review.issues.some((i) =>
              [
                "untranslated-source-segment",
                "untranslated-source-title",
                "numeric-content-differs",
              ].includes(i.code),
            ),
          )
          .map((p) => ({
            productId: p.productId,
            title: p.original.ar.title,
            issues: p.review.issues.filter((i) =>
              [
                "untranslated-source-segment",
                "untranslated-source-title",
                "numeric-content-differs",
              ].includes(i.code),
            ),
          })),
      },
      null,
      2,
    ),
  );
  throw new Error(
    "Resolve incomplete translation coverage before writing a review bundle.",
  );
}
const outputArg = process.argv.find((arg) => arg.startsWith("--output="));
const output = path.resolve(
  root,
  outputArg
    ? outputArg.slice("--output=".length)
    : "migration/localization/proposals/active-products.en.review.json",
);
const allowed = path.resolve(root, "migration/localization/proposals");
if (!output.startsWith(allowed + path.sep) || path.extname(output) !== ".json")
  throw new Error(
    "Write review bundles only as new JSON files inside migration/localization/proposals/.",
  );
// Refuse to write if a concurrent session changed the source while proposals were prepared.
if ((await readFile(importedFile, "utf8")) !== importedRaw)
  throw new Error("Import snapshot changed; retry from the new source.");
if (
  editorialRaw !== null &&
  (await readFile(editorialFile, "utf8")) !== editorialRaw
)
  throw new Error("Editorial snapshot changed; retry from the new source.");
await mkdir(path.dirname(output), { recursive: true });
await writeFile(
  output,
  JSON.stringify(
    {
      schemaVersion: 1,
      status: "requires-review",
      publishable: false,
      sourceHashes: hashes,
      report,
      proposals,
    },
    null,
    2,
  ) + "\n",
  { flag: "wx" },
);
console.log(
  JSON.stringify({ output: path.relative(root, output), ...report }, null, 2),
);
