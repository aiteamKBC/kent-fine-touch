import "server-only";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import path from "node:path";
import type { Product, Role } from "./model";
import { isPublic, publicProduct } from "./model";
export const dataRoot = path.join(process.cwd(), "../database/local");
type Audit = {
  actor: string;
  role: Role;
  timestamp: string;
  productId: string;
  before: Product | null;
  after: Product;
};
type LocalState = { overrides: Record<string, Product>; audit: Audit[] };
const empty = (): LocalState => ({ overrides: {}, audit: [] });
async function state(): Promise<LocalState> {
  try {
    return JSON.parse(
      await readFile(path.join(dataRoot, "editorial.json"), "utf8"),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return empty();
    throw e;
  }
}
export async function allProducts(): Promise<Product[]> {
  let imported: { products: Product[] };
  try {
    imported = JSON.parse(
      await readFile(path.join(dataRoot, "imported.json"), "utf8"),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT")
      return Object.values((await state()).overrides);
    throw e;
  }
  const local = await state();
  const merged = new Map(imported.products.map((p) => [p.id, p]));
  Object.values(local.overrides).forEach((p) => merged.set(p.id, p));
  return [...merged.values()];
}
export async function publicCatalog() {
  const media: Record<string, string> = await readFile(
    path.join(dataRoot, "media.json"),
    "utf8",
  )
    .then(JSON.parse)
    .catch(() => ({}));
  return (await allProducts())
    .filter(isPublic)
    .map(publicProduct)
    .map((p) => ({
      ...p,
      images: p.images.map((i) => ({ ...i, url: media[i.url] || i.url })),
      variants: p.variants.map((v) => ({
        ...v,
        image: media[v.image] || v.image,
      })),
    }));
}
export async function saveProduct(product: Product, role: Role): Promise<void> {
  const prior = writeQueue;
  const task = prior.then(async () => {
    const local = await state();
    const before =
      (await allProducts()).find((p) => p.id === product.id) || null;
    local.overrides[product.id] = product;
    local.audit.push({
      actor: `local-preview:${role}`,
      role,
      timestamp: new Date().toISOString(),
      productId: product.id,
      before,
      after: product,
    });
    await mkdir(dataRoot, { recursive: true });
    const target = path.join(dataRoot, "editorial.json");
    await writeFile(target + ".tmp", JSON.stringify(local, null, 2));
    await rename(target + ".tmp", target);
  });
  writeQueue = task.catch(() => {});
  await task;
}
let writeQueue: Promise<void> = Promise.resolve();
