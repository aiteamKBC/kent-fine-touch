// Copies the site's local files to Supabase Storage, for the live site
// (KENT_MEDIA_STORAGE=supabase). Safe to run again: objects already stored
// with the same size are skipped. Nothing local is changed or deleted.
//
//   npm run media:sync-supabase            upload, then verify
//   npm run media:sync-supabase -- --check verify only
//
// Needs KENT_SUPABASE_URL and KENT_SUPABASE_SECRET_KEY in backend/.env.
// Destinations (see storageAreas in frontend/src/lib/media/storage.ts):
//   frontend/public/media/*         -> product-images/media/
//   database/local/media.json       -> product-images/media/index.json
//   database/local/uploads/*        -> product-images/uploads/
//   database/local/review-files/*   -> review-images/
//   database/local/order-files/*    -> order-files/
// Run it again after downloading more Shopify media or before switching the
// live site to Supabase, so no file is left only on this computer.
import { existsSync, readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";

const root = process.cwd();
const envFile = path.join(root, "backend/.env");
const env = {
  ...(existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {}),
  ...process.env,
};
const base = env.KENT_SUPABASE_URL?.replace(/\/+$/, "");
const key = env.KENT_SUPABASE_SECRET_KEY;
if (!base || !key) {
  console.error("KENT_SUPABASE_URL and KENT_SUPABASE_SECRET_KEY are required.");
  process.exit(1);
}
const api = `${base}/storage/v1`;
const auth = { apikey: key, Authorization: `Bearer ${key}` };
const checkOnly = process.argv.includes("--check");

const types: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  json: "application/json",
};
type Group = {
  label: string;
  dir: string;
  bucket: string;
  prefix: string;
  pattern: RegExp;
};
const groups: Group[] = [
  {
    label: "Imported product photos",
    dir: "frontend/public/media",
    bucket: "product-images",
    prefix: "media/",
    pattern: /^[a-f0-9]+\.(jpg|png|webp|gif|avif)$/,
  },
  {
    label: "Uploaded product photos",
    dir: "database/local/uploads",
    bucket: "product-images",
    prefix: "uploads/",
    pattern: /^[a-f0-9]{64}\.(jpg|png|webp)$/,
  },
  {
    label: "Review screenshots",
    dir: "database/local/review-files",
    bucket: "review-images",
    prefix: "",
    pattern: /^[a-f0-9]{64}\.webp$/,
  },
  {
    label: "Order files",
    dir: "database/local/order-files",
    bucket: "order-files",
    prefix: "",
    pattern: /^[a-f0-9]{64}\.(jpg|png|webp)$/,
  },
];

async function stored(bucket: string, prefix: string) {
  const sizes = new Map<string, number>();
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${api}/object/list/${bucket}`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix: prefix.replace(/\/$/, ""),
        limit: 1000,
        offset,
      }),
    });
    if (!res.ok) throw new Error(`List ${bucket}: ${res.status} ${await res.text()}`);
    const page = (await res.json()) as {
      name: string;
      id: string | null;
      metadata?: { size?: number };
    }[];
    for (const item of page)
      if (item.id) sizes.set(item.name, item.metadata?.size ?? -1);
    if (page.length < 1000) return sizes;
  }
}

async function upload(bucket: string, object: string, bytes: Buffer, type: string, cache: string) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${api}/object/${bucket}/${object}`, {
      method: "POST",
      headers: {
        ...auth,
        "Content-Type": type,
        "Cache-Control": cache,
        "x-upsert": "true",
      },
      body: new Uint8Array(bytes),
    });
    if (res.ok) return;
    const detail = `${res.status} ${(await res.text()).slice(0, 200)}`;
    if (attempt >= 3) throw new Error(`Upload ${bucket}/${object}: ${detail}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

async function parallel<T>(items: T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await run(items[next++]);
    }),
  );
}

let problems = 0;
for (const group of groups) {
  const dir = path.join(root, group.dir);
  const local = existsSync(dir)
    ? (await readdir(dir)).filter((n) => group.pattern.test(n))
    : [];
  const remote = await stored(group.bucket, group.prefix);
  let uploaded = 0;
  let skipped = 0;
  const failed: string[] = [];
  await parallel(local, 8, async (name) => {
    const bytes = await readFile(path.join(dir, name));
    if (remote.get(name) === bytes.length) {
      skipped++;
      return;
    }
    if (checkOnly) {
      failed.push(name);
      return;
    }
    try {
      await upload(
        group.bucket,
        `${group.prefix}${name}`,
        bytes,
        types[name.split(".").pop()!],
        "max-age=31536000",
      );
      uploaded++;
    } catch (e) {
      failed.push(name);
      console.error(String(e));
    }
  });
  problems += failed.length;
  console.log(
    `${group.label}: ${local.length} local, ${skipped} already in Supabase, ${uploaded} uploaded` +
      (failed.length ? `, ${failed.length} ${checkOnly ? "missing" : "failed"}` : ""),
  );
}

// The index of imported photos (Shopify source URL -> /media/<file>) that
// the live site reads, and a check that every file it names is stored.
const indexFile = path.join(root, "database/local/media.json");
if (existsSync(indexFile)) {
  const text = await readFile(indexFile, "utf8");
  const index = JSON.parse(text) as Record<string, string>;
  if (!checkOnly)
    await upload(
      "product-images",
      "media/index.json",
      Buffer.from(text),
      types.json,
      "no-cache",
    );
  const media = await stored("product-images", "media/");
  const missing = Object.values(index).filter(
    (url) => !media.has(url.replace(/^\/media\//, "")),
  );
  problems += missing.length;
  console.log(
    `Media index: ${Object.keys(index).length} entries${checkOnly ? "" : " uploaded"}, ` +
      (missing.length
        ? `${missing.length} files it names are missing from Supabase`
        : "every file it names is in Supabase") +
      (media.has("index.json") ? "" : " (index.json not in Supabase yet)"),
  );
  if (!media.has("index.json")) problems++;
} else console.log("Media index: database/local/media.json not found");

if (problems) {
  console.error(`${problems} problem(s): see above.`);
  process.exit(1);
}
console.log("All local files are in Supabase.");
