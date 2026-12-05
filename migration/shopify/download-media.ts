import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { Product } from "../../frontend/src/lib/model";
import { createJsonCheckpoint } from "./checkpoint";
const root = process.cwd();
const dir = path.join(root, "frontend/public/media");
await mkdir(dir, { recursive: true });
const { products } = JSON.parse(
  await readFile(path.join(root, "database/local/imported.json"), "utf8"),
) as { products: Product[] };
const manifestPath = path.join(root, "database/local/media.json");
const manifest: Record<string, string> = await readFile(manifestPath, "utf8")
  .then(JSON.parse)
  .catch(() => ({}));
// Visible primary photos first, then remaining visible gallery photos. Hidden media is opt-in.
const active = products.filter((p) => p.status === "Active");
const queue = [
  ...active.map((p) => p.images[0]?.url),
  ...active.flatMap((p) => p.images.map((i) => i.url)),
  ...(process.argv.includes("--all")
    ? products.flatMap((p) => p.images.map((i) => i.url))
    : []),
].filter((x): x is string => !!x);
const limitArg = process.argv.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : queue.length;
const requestedUrls = [...new Set(queue)].slice(0, limit);
const urls = [...requestedUrls];
let done = 0;
let verifiedExisting = 0;
const failures: { url: string; error: string }[] = [];
const checkpointWarnings: { url: string; error: string }[] = [];
const sharp = (await import("sharp")).default;
const checkpoint = createJsonCheckpoint(manifestPath);
async function worker() {
  for (;;) {
    const url = urls.shift();
    if (!url) return;
    if (manifest[url]) {
      try {
        await sharp(
          path.join(root, "frontend/public", manifest[url]),
        ).metadata();
        verifiedExisting++;
        continue;
      } catch {
        delete manifest[url];
      }
    }
    try {
      if (new URL(url).hostname !== "cdn.shopify.com")
        throw new Error("Unapproved media host; review required");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(25000),
        redirect: "error",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 20 * 1024 * 1024)
        throw new Error("Image exceeds 20MB");
      const meta = await sharp(bytes).metadata();
      if (!meta.width || !meta.height) throw new Error("Invalid image");
      const filename = createHash("sha256").update(url).digest("hex") + ".webp";
      await sharp(bytes)
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 88 })
        .toFile(path.join(dir, filename));
      // Re-open persisted bytes to verify the independently stored preview asset.
      await sharp(path.join(dir, filename)).metadata();
      manifest[url] = `/media/${filename}`;
      done++;
      try {
        await checkpoint(manifest);
      } catch (error) {
        checkpointWarnings.push({ url, error: String(error) });
      }
    } catch (e) {
      failures.push({ url, error: String(e) });
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
// Also checkpoint all verified existing files on a rerun. Fail visibly if the
// final manifest cannot be persisted; never fall back to a partial JSON write.
await checkpoint(manifest);
await writeFile(
  path.join(root, "migration/shopify/reports/media-report.json"),
  JSON.stringify(
    {
      requested: requestedUrls.length,
      downloaded: done,
      verifiedExisting,
      totalStored: Object.keys(manifest).length,
      remainingActiveImages: [
        ...new Set(active.flatMap((p) => p.images.map((i) => i.url))),
      ].filter((url) => !manifest[url]).length,
      remainingCatalogImages: [
        ...new Set(products.flatMap((p) => p.images.map((i) => i.url))),
      ].filter((url) => !manifest[url]).length,
      failures,
      checkpointWarnings,
      remainingRemote:
        "Gallery URLs absent from media.json still depend on Shopify CDN.",
    },
    null,
    2,
  ),
);
console.log({
  requested: requestedUrls.length,
  downloaded: done,
  verifiedExisting,
  totalStored: Object.keys(manifest).length,
  failures: failures.length,
  checkpointWarnings: checkpointWarnings.length,
});
