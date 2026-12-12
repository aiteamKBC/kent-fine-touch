import { byPrice, type CardProduct, type Category, type Role } from "./model";

// The three storefront collections are the existing product categories; no
// separate collection records are created.
export const collectionKeys = [
  "office-sets",
  "accessories",
  "crystal",
] as const;
export type CollectionKey = (typeof collectionKeys)[number];
export function isCollectionKey(value: unknown): value is CollectionKey {
  return (
    typeof value === "string" &&
    (collectionKeys as readonly string[]).includes(value)
  );
}

// A saved manual order: stable product IDs, first to last. Collections without
// a saved order keep the storefront default (highest price first).
export type CollectionOrder = {
  ids: string[];
  updatedAt: string;
  updatedBy: Role;
};
export type CollectionOrders = Partial<Record<CollectionKey, CollectionOrder>>;
export type CollectionAuditEntry = {
  version: 1;
  actor: string;
  role: Role;
  timestamp: string;
  collection: CollectionKey;
  action: "reorder";
  before: string[] | null;
  after: string[];
};
export type CollectionsState = {
  version: 1;
  orders: CollectionOrders;
  audit: CollectionAuditEntry[];
};
export const emptyCollections = (): CollectionsState => ({
  version: 1,
  orders: {},
  audit: [],
});

// Places products in the saved order. Products missing from the saved list
// (added after it was saved) follow at the end, highest price first. IDs that
// no longer match a product (deleted, hidden from this audience, moved to
// another category) are skipped, so hidden products never surface.
export function applyOrder<T extends CardProduct>(
  products: T[],
  ids: readonly string[] | undefined,
): T[] {
  const byDefault = [...products].sort(byPrice("high"));
  if (!ids?.length) return byDefault;
  const rank = new Map(ids.map((id, i) => [id, i]));
  const ranked = products
    .filter((p) => rank.has(p.id))
    .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  return [...ranked, ...byDefault.filter((p) => !rank.has(p.id))];
}

// Comparator form of applyOrder for one category inside a mixed list.
export function byCollectionOrder(ids: readonly string[]) {
  const rank = new Map(ids.map((id, i) => [id, i]));
  const price = byPrice("high");
  return (a: CardProduct, b: CardProduct) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return price(a, b);
  };
}

export const isCollectionCategory = (c: Category): c is CollectionKey =>
  isCollectionKey(c);

// Only the saved product IDs per collection reach the browser.
export function savedOrderIds(
  orders: CollectionOrders,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(orders).map(([key, order]) => [key, order!.ids]),
  );
}
