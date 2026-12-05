import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { Product } from "../../frontend/src/lib/model";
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
const urls = [...new Set(queue)].slice(0, limit);
let done = 0;
const failures: { url: string; error: string }[] = [];
const sharp = (await import("sharp")).default;
let checkpointQueue = Promise.resolve();
function checkpoint() {
  const snapshot = JSON.stringify(manifest, null, 2);
  checkpointQueue = checkpointQueue
    .then(() => writeFile(manifestPath + ".tmp", snapshot))
    .then(async () => {
      const { rename } = await import("node:fs/promises");
      await rename(manifestPath + ".tmp", manifestPath);
    });
  return checkpointQueue;
}
async function worker() {
  for (;;) {
    const url = urls.shift();
    if (!url) return;
    if (manifest[url]) {
      try {
        await sharp(
          path.join(root, "frontend/public", manifest[url]),
        ).metadata();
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
      await checkpoint();
    } catch (e) {
      failures.push({ url, error: String(e) });
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
await writeFile(
  path.join(root, "migration/shopify/reports/media-report.json"),
  JSON.stringify(
    {
      downloaded: done,
      totalStored: Object.keys(manifest).length,
      failures,
      remainingRemote:
        "Gallery URLs absent from media.json still depend on Shopify CDN.",
    },
    null,
    2,
  ),
);
console.log({
  downloaded: done,
  totalStored: Object.keys(manifest).length,
  failures: failures.length,
});
