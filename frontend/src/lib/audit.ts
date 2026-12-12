import type { HistoricalRole, Product, Role } from "./model";

export type AuditAction = "create" | "update" | "delete";
export type FieldChange = { field: string; before: unknown; after: unknown };
// Version 2 entries record only the fields that changed. Legacy (version 1)
// entries stored complete before/after records and are preserved unchanged.
export type AuditEntryV2 = {
  version: 2;
  actor: string;
  // Stored entries may name the removed EDITOR role; new entries never do.
  role: HistoricalRole;
  timestamp: string;
  productId: string;
  action: AuditAction;
  changes: FieldChange[];
};
export type LegacyAuditEntry = {
  version?: undefined;
  actor: string;
  role: HistoricalRole;
  timestamp: string;
  productId: string;
  before: Product | null;
  after: Product;
};
export type AuditEntry = AuditEntryV2 | LegacyAuditEntry;

// Raw migration rows are server-side provenance, never edited by staff, and too
// large to duplicate into every audit entry.
const ignored = new Set(["source"]);
// Objects diffed one level deeper so a title or price edit records one field.
const nested = new Set(["title", "description", "customization", "attributes"]);

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function diffProducts(
  before: Product | null,
  after: Product,
): FieldChange[] {
  const changes: FieldChange[] = [];
  const keys = new Set([
    ...Object.keys(before || {}),
    ...Object.keys(after),
  ]) as Set<keyof Product>;
  for (const key of keys) {
    if (ignored.has(key)) continue;
    const a = before?.[key];
    const b = after[key];
    if (same(a, b)) continue;
    if (key === "variants" && before) {
      changes.push(...diffVariants(before.variants, after.variants));
    } else if (
      before &&
      nested.has(key) &&
      a &&
      b &&
      typeof a === "object" &&
      typeof b === "object"
    ) {
      const inner = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of inner) {
        const x = (a as Record<string, unknown>)[k];
        const y = (b as Record<string, unknown>)[k];
        if (!same(x, y))
          changes.push({
            field: `${key}.${k}`,
            before: x ?? null,
            after: y ?? null,
          });
      }
    } else {
      changes.push({ field: key, before: a ?? null, after: b ?? null });
    }
  }
  return changes;
}

function diffVariants(
  before: Product["variants"],
  after: Product["variants"],
): FieldChange[] {
  const changes: FieldChange[] = [];
  const old = new Map(before.map((v) => [v.id, v]));
  const next = new Map(after.map((v) => [v.id, v]));
  for (const [id, v] of next) {
    const prior = old.get(id);
    if (!prior) {
      changes.push({ field: `variants[${id}]`, before: null, after: v });
      continue;
    }
    for (const k of Object.keys(v) as (keyof typeof v)[]) {
      if (!same(prior[k], v[k]))
        changes.push({
          field: `variants[${id}].${k}`,
          before: prior[k],
          after: v[k],
        });
    }
  }
  for (const [id, v] of old)
    if (!next.has(id))
      changes.push({ field: `variants[${id}]`, before: v, after: null });
  const order = (list: Product["variants"]) => list.map((v) => v.id);
  if (changes.length === 0 && !same(order(before), order(after)))
    changes.push({
      field: "variants.order",
      before: order(before),
      after: order(after),
    });
  return changes;
}

export function auditEntry(
  before: Product | null,
  after: Product,
  role: Role,
  action: AuditAction,
  timestamp = new Date().toISOString(),
): AuditEntryV2 {
  return {
    version: 2,
    actor: `local-preview:${role}`,
    role,
    timestamp,
    productId: after.id,
    action,
    changes: diffProducts(before, after),
  };
}
