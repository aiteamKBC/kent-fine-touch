// Lossless extraction of the separate bird component from the supplied logo.
// No tracing, resizing, recoloring, or changes to the original asset.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const source = new URL(
  "../../frontend/public/brand/logo-dark.png",
  import.meta.url,
);
const bytes = await readFile(source);
const expected =
  "f10e726a16fda0c218b30a123d10e05770d548f4068d6c25474be8c06c429b92";
if (createHash("sha256").update(bytes).digest("hex") !== expected)
  throw new Error("Inspect the new original logo before extracting its bird.");

const { data, info } = await sharp(bytes)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const count = info.width * info.height;
const visited = new Uint8Array(count);
// The topmost nontransparent component is the original bird, above the lettering.
const seed = Array.from({ length: count }, (_, i) => i).find(
  (i) => data[i * 4 + 3] > 0,
);
if (seed === undefined) throw new Error("The source logo is empty.");
const pixels = [seed];
visited[seed] = 1;
for (let i = 0; i < pixels.length; i++) {
  const p = pixels[i],
    x = p % info.width;
  const neighbors = [p - info.width, p + info.width];
  if (x > 0) neighbors.push(p - 1);
  if (x < info.width - 1) neighbors.push(p + 1);
  for (const n of neighbors) {
    if (n >= 0 && n < count && !visited[n] && data[n * 4 + 3] > 0) {
      visited[n] = 1;
      pixels.push(n);
    }
  }
}
const left = Math.min(...pixels.map((p) => p % info.width));
const top = Math.min(...pixels.map((p) => Math.floor(p / info.width)));
const width = Math.max(...pixels.map((p) => p % info.width)) - left + 1;
const height =
  Math.max(...pixels.map((p) => Math.floor(p / info.width))) - top + 1;
const mask = Buffer.alloc(width * height * 4);
for (const p of pixels) {
  const target =
    ((Math.floor(p / info.width) - top) * width + (p % info.width) - left) * 4;
  data.copy(mask, target, p * 4, p * 4 + 4);
}
await sharp(mask, { raw: { width, height, channels: 4 } })
  .png()
  .toFile(
    fileURLToPath(
      new URL("../../frontend/public/brand/bird-mask.png", import.meta.url),
    ),
  );
console.log(
  `Original bird: ${width} x ${height}, ${pixels.length} unmodified source pixels.`,
);
