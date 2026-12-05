import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { parseCatalog } from "./parser";
const root = process.cwd();
const file = path.join(root, "migration/shopify/products_export_1.csv");
const csv = await readFile(file, "utf8").catch(() => {
  throw new Error(
    `Missing essential asset: ${file}. Copy the original CSV here, then rerun npm.cmd run import:products.`,
  );
});
const { products, report } = parseCatalog(csv);
await mkdir(path.join(root, "database/local"), { recursive: true });
await mkdir(path.join(root, "migration/shopify/reports"), { recursive: true });
const target = path.join(root, "database/local/imported.json");
const prior = await readFile(target, "utf8")
  .then(JSON.parse)
  .catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return { products: [] };
    throw e;
  });
const absent = prior.products.filter(
  (p: { id: string }) => !products.some((next) => next.id === p.id),
);
await writeFile(
  target + ".tmp",
  JSON.stringify({ products: [...products, ...absent] }, null, 2),
);
await rename(target + ".tmp", target);
await writeFile(
  path.join(root, "migration/shopify/reports/import-report.json"),
  JSON.stringify(
    {
      ...report,
      missingEnglishTranslations: products
        .filter((p) => !p.title.en)
        .map((p) => p.id),
      absentFromLatestSource: absent.map((p: { handle: string }) => p.handle),
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify(
    {
      ...report,
      missingFields: report.missingFields.length,
      ambiguousMappings: report.ambiguousMappings.length,
      zeroPrices: report.zeroPrices.length,
      inventoryAnomalies: report.inventoryAnomalies.length,
      duplicateSkus: Object.keys(report.duplicateSkus).length,
    },
    null,
    2,
  ),
);
console.log(
  "Source snapshot replaced by stable handle IDs. Local editorial overrides and deletion records were preserved. Full private report: migration/shopify/reports/import-report.json",
);
