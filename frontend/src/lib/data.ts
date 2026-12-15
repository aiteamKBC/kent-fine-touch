import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type {
  AdminProduct,
  CardProduct,
  Product,
  PublicProduct,
  Role,
} from "./model";
import { adminProduct, cardProduct, isPublic, publicProduct } from "./model";
import type { AuditAction } from "./audit";
import { backend, BackendError, revalidatingCache } from "./backend";
import { withKinds } from "./media/classification";
import { mainImage, thumbnailUrl, uploadPattern } from "./media/images";
import {
  deliveryUrl,
  importedMedia,
  mediaStorage,
  supabaseConfig,
} from "./media/storage";
import { officeContents, officePublicCopy } from "./office-sets/server";
import {
  collectionKeys,
  type CollectionKey,
  type CollectionOrders,
} from "./collections";
export { BackendError };
// Products, collection orders and the audit history live in the Django
// backend (backend/, see lib/backend.ts). The data directory still holds the
// media index (media.json) and uploaded files.
// KENT_DATA_DIR lets automated tests run against an isolated fixture directory.
export const dataRoot = process.env.KENT_DATA_DIR
  ? path.resolve(process.env.KENT_DATA_DIR)
  : path.join(process.cwd(), "../database/local");
// Parsed JSON is reused while the file's modification time and size are
// unchanged, so storefront requests no longer re-parse the multi-megabyte
// snapshot every time. Cached values are shared: callers must not mutate them.
// Writes read fresh state (see `state`) and invalidate the cache explicitly.
const parsed = new Map<string, { key: string; value: unknown }>();
async function cachedJson<T>(file: string, fallback: () => T): Promise<T> {
  const full = path.join(dataRoot, file);
  let info;
  try {
    info = await stat(full);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback();
    throw e;
  }
  const key = `${info.mtimeMs}:${info.size}`;
  const hit = parsed.get(full);
  if (hit?.key === key) return hit.value as T;
  const value = JSON.parse(await readFile(full, "utf8")) as T;
  parsed.set(full, { key, value });
  return value;
}
const productsCache = revalidatingCache<{ products: Product[] }>("products");
const collectionsCache = revalidatingCache<{ orders: CollectionOrders }>(
  "collections",
);
// Every product record, deleted included (callers apply visibility). Shared
// cached values: callers must not mutate them.
export async function allProducts(): Promise<Product[]> {
  return (await productsCache.get()).products;
}
// Staff catalog: every non-deleted product, Hidden included, as explicit DTOs.
// Images carry their effective kind (product photo or dimension image) and a
// thumbnail map so the media manager never loads full-size CDN originals.
export async function adminCatalog(): Promise<AdminProduct[]> {
  const media = await mediaMap();
  return (await allProducts())
    .filter((p) => !p.deletedAt)
    .map((product) => {
      const p = adminProduct(product);
      const previews: Record<string, string> = {};
      for (const url of [
        ...p.images.map((i) => i.url),
        ...p.variants.map((v) => v.image),
      ])
        if (url) {
          const thumb = thumbnailUrl(url, media);
          if (thumb !== url) previews[url] = thumb;
        }
      return {
        ...p,
        images: withKinds(p.images),
        previews,
        ...(p.category === "office-sets"
          ? {
              officeSetFields: {
                descriptionAr: officePublicCopy(product).description.ar,
                contentsAr: officeContents(product).map((item) => item.ar),
              },
            }
          : {}),
      };
    });
}
export async function publicCatalog(): Promise<PublicProduct[]> {
  const media = await mediaMap();
  return (await allProducts())
    .filter(isPublic)
    .map(publicProduct)
    .map((p) => ({
      ...p,
      // Kinds resolve from the source URL, before the local copy is swapped in.
      images: withKinds(p.images).map((i) => ({
        ...i,
        url: deliveryUrl(media[i.url] || i.url),
      })),
      variants: p.variants.map((v) => ({
        ...v,
        image: deliveryUrl(media[v.image] || v.image),
      })),
    }));
}
// Route-specific public loaders. Pages receive only what they render.
export async function catalogCards(): Promise<CardProduct[]> {
  return (await publicCatalog()).map(cardProduct);
}
export async function cardsByIds(ids: string[]): Promise<CardProduct[]> {
  const wanted = new Set(ids);
  return (await catalogCards()).filter((p) => wanted.has(p.id));
}
export async function publicProductByHandle(
  handle: string,
): Promise<PublicProduct | null> {
  return (await publicCatalog()).find((p) => p.handle === handle) ?? null;
}
export async function saveProduct(
  product: Product,
  role: Role,
  action: AuditAction,
): Promise<void> {
  const prior = writeQueue;
  const task = prior.then(async () => {
    const before =
      (await allProducts()).find((p) => p.id === product.id) || null;
    // Older editors omit this field. Merge independent text and list edits
    // against the latest saved values while holding the product write queue.
    const saved =
      action === "update" && before?.officeSetCopy
        ? {
            ...product,
            officeSetCopy: {
              ...before.officeSetCopy,
              ...product.officeSetCopy,
            },
          }
        : product;
    // The backend validates, records the field-level audit entry (none when
    // nothing changed) and refuses conflicts (BackendError).
    await backend(`products/${encodeURIComponent(product.id)}`, {
      method: "PUT",
      role,
      body: { action, product: saved },
    });
  });
  writeQueue = task.catch(() => {});
  await task;
}
let writeQueue: Promise<void> = Promise.resolve();

// ---------- Collections (manual product order per category) ----------
// Stored in the backend, separate from products, so Shopify re-imports never
// touch them. Orders reference stable product IDs.
export async function collectionOrders(): Promise<CollectionOrders> {
  return (await collectionsCache.get()).orders;
}
// Index of product photos imported from Shopify: source URL -> /media/<file>.
// Locally it is database/local/media.json; on the live site the same index is
// read from Supabase (media/index.json) and refreshed every ten minutes. When
// it cannot be read, the last good copy is kept (or none: images then load
// from their source URL).
const mediaIndexTtl = 10 * 60 * 1000;
let remoteMediaIndex:
  | { at: number; value: Promise<Record<string, string>> }
  | undefined;
let lastGoodMediaIndex: Record<string, string> = {};
async function mediaMap(): Promise<Record<string, string>> {
  const config = supabaseConfig();
  if (!config)
    return cachedJson<Record<string, string>>("media.json", () => ({})).catch(
      () => ({}) as Record<string, string>,
    );
  if (remoteMediaIndex && Date.now() - remoteMediaIndex.at < mediaIndexTtl)
    return remoteMediaIndex.value;
  const value = fetch(
    `${config.url}/storage/v1/object/${importedMedia.bucket}/${importedMedia.prefix}index.json`,
    {
      headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
      cache: "no-store",
    },
  )
    .then(async (res) => {
      if (!res.ok) throw new Error(`media index ${res.status}`);
      lastGoodMediaIndex = (await res.json()) as Record<string, string>;
      return lastGoodMediaIndex;
    })
    .catch((e) => {
      console.error("Could not read the media index from Supabase", e);
      // Try again on the next request rather than after ten minutes.
      remoteMediaIndex = undefined;
      return lastGoodMediaIndex;
    });
  remoteMediaIndex = { at: Date.now(), value };
  return value;
}
export type AdminCollectionItem = {
  id: string;
  title: { ar: string; en: string };
  status: Product["status"];
  price: number | null;
  image: string | null;
};
export type AdminCollection = {
  key: CollectionKey;
  items: AdminCollectionItem[];
  saved: { updatedAt: string; updatedBy: Role } | null;
};
// Staff view of each collection, in its current storefront order: the saved
// order first, then products added since, highest price first. Hidden products
// are included (staff only); deleted products are not.
export async function adminCollections(): Promise<AdminCollection[]> {
  const [products, orders, media] = await Promise.all([
    allProducts(),
    collectionOrders(),
    mediaMap(),
  ]);
  const lowest = (p: Product) => {
    const prices = p.variants.map((v) => v.price).filter((n) => n > 0);
    return prices.length ? Math.min(...prices) : null;
  };
  return collectionKeys.map((key) => {
    const members = products.filter((p) => !p.deletedAt && p.category === key);
    const saved = orders[key];
    const rank = new Map((saved?.ids ?? []).map((id, i) => [id, i]));
    const byPriceDesc = (a: Product, b: Product) =>
      (lowest(b) ?? -1) - (lowest(a) ?? -1);
    const ordered = [
      ...members
        .filter((p) => rank.has(p.id))
        .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!),
      ...members.filter((p) => !rank.has(p.id)).sort(byPriceDesc),
    ];
    return {
      key,
      saved: saved
        ? { updatedAt: saved.updatedAt, updatedBy: saved.updatedBy }
        : null,
      items: ordered.map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        price: lowest(p),
        image: (() => {
          const main = mainImage(withKinds(p.images));
          return main ? thumbnailUrl(main.url, media) : null;
        })(),
      })),
    };
  });
}
export class CollectionConflict extends Error {}
// Saves one collection's order with an audit entry. `expected` is the
// updatedAt the editor started from (null when no order was saved yet); a
// mismatch means someone saved in the meantime and nothing is written.
export async function saveCollectionOrder(
  key: CollectionKey,
  ids: string[],
  role: Role,
  expected: string | null,
): Promise<string> {
  try {
    const { data } = await backend<{ updatedAt: string }>(
      `collections/${key}`,
      { method: "PUT", role, body: { ids, expected } },
    );
    return data!.updatedAt;
  } catch (e) {
    if (e instanceof BackendError && e.status === 409)
      throw new CollectionConflict();
    throw e;
  }
}

// ---------- Uploaded media ----------
const uploadUrls = (p: Product) =>
  [...p.images.map((i) => i.url), ...p.variants.map((v) => v.image)].filter(
    (url) => uploadPattern.test(url),
  );
// True when a visible (Active, not deleted) product uses this upload.
export async function publicUploadReferenced(url: string) {
  return (await allProducts()).some(
    (p) => isPublic(p) && uploadUrls(p).includes(url),
  );
}
// Uploads that are missing from storage (a save must not reference them).
export async function missingUploads(urls: string[]) {
  const storage = mediaStorage();
  const missing: string[] = [];
  for (const url of new Set(urls.filter((u) => uploadPattern.test(u))))
    if (!(await storage.exists(url.slice("/uploads/".length))))
      missing.push(url);
  return missing;
}
// After a product save, deletes uploaded files that the save stopped using,
// but only when no product record at all (Hidden and deleted included, so
// history stays restorable) still references them. Imported Shopify media
// is never touched.
// Uploads that no product has referenced for a day (an editor closed without
// saving) are swept at the same time.
const orphanAge = 24 * 60 * 60 * 1000;
export async function releaseUploads(urls: string[]) {
  const prior = writeQueue;
  const task = prior.then(async () => {
    const storage = mediaStorage();
    const used = new Set((await allProducts()).flatMap(uploadUrls));
    const stale = (await storage.list())
      .filter((f) => Date.now() - f.modified > orphanAge)
      .map((f) => `/uploads/${f.name}`);
    const candidates = [
      ...new Set([...urls, ...stale].filter((u) => uploadPattern.test(u))),
    ];
    const removed: string[] = [];
    for (const url of candidates)
      if (!used.has(url)) {
        await storage.remove(url.slice("/uploads/".length));
        removed.push(url);
      }
    return removed;
  });
  writeQueue = task.then(
    () => {},
    () => {},
  );
  return task;
}
