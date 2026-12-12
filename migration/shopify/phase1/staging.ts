import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { digest, type Plan, type StageRow, type Table } from "./core";

const tables = new Set<Table>([
  "source_file",
  "raw_record",
  "customer",
  "contact",
  "address",
  "consent",
  "order",
  "order_amount",
  "order_item",
  "shipping",
  "transaction",
  "candidate",
  "issue",
]);
export function validatePlan(plan: Plan): void {
  if (
    plan.schemaVersion !== 1 ||
    !/^stg_batch_[a-f0-9]{64}$/.test(plan.batchKey) ||
    !Array.isArray(plan.rows)
  )
    throw new Error("INVALID_STAGING_PLAN");
  const seen = new Set<string>();
  for (const row of plan.rows) {
    if (
      !tables.has(row.table) ||
      !/^stg_[a-z_]+_[a-f0-9]{64}$/.test(row.key) ||
      !row.data ||
      typeof row.data !== "object"
    )
      throw new Error("INVALID_STAGING_ROW");
    const identity = `${row.table}:${row.key}`;
    if (seen.has(identity)) throw new Error("DUPLICATE_STAGING_KEY");
    seen.add(identity);
    if (
      (row.table === "candidate" && row.data.approved !== false) ||
      (row.table === "consent" && row.data.sendingAllowed !== false) ||
      (row.table === "contact" && row.data.verified !== false) ||
      (row.table === "customer" &&
        row.data.accountState !== "inactive_imported") ||
      (row.table === "order" && row.data.customerKey !== null) ||
      (row.table === "order_item" &&
        (row.data.productId !== null || row.data.variantId !== null))
    )
      throw new Error("UNAPPROVED_STAGING_ACTIVATION");
  }
  const keys = new Set(plan.rows.map((r) => r.key));
  for (const row of plan.rows) {
    for (const field of [
      "fileKey",
      "rawRecordKey",
      "orderKey",
      "customerKey",
      "ownerKey",
      "subjectKey",
    ]) {
      const ref = row.data[field];
      if (ref != null && (typeof ref !== "string" || !keys.has(ref)))
        throw new Error("MISSING_STAGING_RELATIONSHIP");
    }
    for (const field of ["rawRecordKeys", "recordKeys"]) {
      const refs = row.data[field];
      if (
        refs != null &&
        (!Array.isArray(refs) ||
          refs.some((r) => typeof r !== "string" || !keys.has(r)))
      )
        throw new Error("MISSING_STAGING_PROVENANCE");
    }
  }
}

/** Reference transaction adapter. No operational database, network or effects.
 * A future PostgreSQL adapter must lock the batch, insert immutable versions,
 * compare conflicts and commit atomically; see schema.sql / README.md.
 */
export class MemoryStagingStore {
  private records = new Map<string, StageRow>();
  private batches = new Map<string, string>();
  // Owner decisions are separate and are NEVER part of an importer's write set.
  readonly decisions = new Map<string, { approved: boolean; note: string }>();
  get size() {
    return this.records.size;
  }
  snapshot() {
    return structuredClone([...this.records.values()]);
  }
  apply(plan: Plan): { inserted: number; unchanged: number } {
    validatePlan(plan);
    const signature = digest(JSON.stringify(plan));
    const oldSignature = this.batches.get(plan.batchKey);
    if (oldSignature && oldSignature !== signature)
      throw new Error("BATCH_CONTENT_CONFLICT");
    const next = new Map(this.records);
    let inserted = 0,
      unchanged = 0;
    for (const row of plan.rows) {
      const key = `${row.table}:${row.key}`,
        old = next.get(key);
      if (old) {
        if (JSON.stringify(old) !== JSON.stringify(row))
          throw new Error("IMMUTABLE_STAGING_CONFLICT");
        unchanged++;
      } else {
        next.set(key, structuredClone(row));
        inserted++;
      }
    }
    this.records = next;
    this.batches.set(plan.batchKey, signature);
    return { inserted, unchanged };
  }
}

const aad = Buffer.from("kent-fine-touch:shopify-phase1:v1", "utf8");
export function encryptPlan(plan: Plan, key: Uint8Array): string {
  if (key.length !== 32) throw new Error("INVALID_ENCRYPTION_KEY");
  validatePlan(plan);
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(plan), "utf8"),
    cipher.final(),
  ]);
  return JSON.stringify({
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  });
}
export function decryptPlan(envelope: string, key: Uint8Array): Plan {
  try {
    if (key.length !== 32) throw new Error();
    const value = JSON.parse(envelope);
    if (value.version !== 1 || value.algorithm !== "aes-256-gcm")
      throw new Error();
    const iv = Buffer.from(value.iv, "base64"),
      tag = Buffer.from(value.tag, "base64");
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const plan = JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(value.ciphertext, "base64")),
        decipher.final(),
      ]).toString("utf8"),
    ) as Plan;
    validatePlan(plan);
    return plan;
  } catch {
    throw new Error("STAGING_DECRYPTION_FAILED");
  }
}
