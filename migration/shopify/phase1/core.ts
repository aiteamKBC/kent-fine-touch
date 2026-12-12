import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";

export const FILES = {
  customers: "customers_export.csv",
  orders: "orders_export_1.csv",
  transactions: "transactions_export_1.csv",
  products: "products_export_1.csv",
} as const;
export type SourceKind = keyof typeof FILES;
export type Row = Record<string, string>;
export type SourceRecord = { key: string; number: number; row: Row };
export type SourceFile = {
  kind: SourceKind;
  name: string;
  hash: string;
  bytes: number;
  headers: string[];
  records: SourceRecord[];
};
export const digest = (value: string | Uint8Array) =>
  createHash("sha256").update(value).digest("hex");
export const localKey = (kind: string, value: string) =>
  `stg_${kind}_${digest(value)}`;
export const filled = (value: string | undefined): value is string =>
  Boolean(value?.trim());
export const requiredHeaders: Record<SourceKind, readonly string[]> = {
  customers: [
    "Customer ID",
    "Email",
    "Phone",
    "Accepts Email Marketing",
    "Accepts SMS Marketing",
    "Total Orders",
    "Total Spent",
  ],
  orders: [
    "Name",
    "Id",
    "Email",
    "Currency",
    "Total",
    "Created at",
    "Financial Status",
    "Lineitem name",
    "Lineitem quantity",
    "Lineitem price",
    "Lineitem sku",
  ],
  transactions: [
    "Order",
    "Name",
    "Kind",
    "Status",
    "Created At",
    "Amount",
    "Currency",
  ],
  products: [
    "Handle",
    "Title",
    "Variant SKU",
    "Variant Price",
    "Option1 Name",
    "Option1 Value",
  ],
};

/** Errors contain codes only: csv-parse errors can embed private cell contents. */
export function readSource(kind: SourceKind, bytes: Uint8Array): SourceFile {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("INVALID_UTF8");
  }
  let rows: string[][];
  try {
    rows = parse(text, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: false,
    }) as string[][];
  } catch {
    throw new Error("INVALID_CSV_STRUCTURE");
  }
  const headers = rows.shift();
  if (
    !headers?.length ||
    headers.some((h) => !h.trim()) ||
    new Set(headers).size !== headers.length
  )
    throw new Error("INVALID_CSV_HEADERS");
  if (requiredHeaders[kind].some((h) => !headers.includes(h)))
    throw new Error("MISSING_REQUIRED_HEADERS");
  const hash = digest(bytes);
  return {
    kind,
    name: FILES[kind],
    hash,
    bytes: bytes.byteLength,
    headers,
    // number is the logical CSV record INCLUDING the header, not a physical line.
    records: rows.map((values, i) => ({
      key: localKey("raw", `${hash}:${i + 2}`),
      number: i + 2,
      row: Object.fromEntries(headers.map((h, j) => [h, values[j]])),
    })),
  };
}

export type Decimal = { units: bigint; scale: number };
export function decimal(raw: string | undefined): Decimal | null {
  if (!raw || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  return { units: BigInt(whole + fraction), scale: fraction.length };
}
export function sum(values: Decimal[]): Decimal {
  const scale = Math.max(0, ...values.map((v) => v.scale));
  return {
    units: values.reduce(
      (n, v) => n + v.units * 10n ** BigInt(scale - v.scale),
      0n,
    ),
    scale,
  };
}
export function equals(a: Decimal, b: Decimal): boolean {
  return sum([a, { ...b, units: -b.units }]).units === 0n;
}
export function subtract(a: Decimal, b: Decimal) {
  return sum([a, { ...b, units: -b.units }]);
}

export function sourceDate(raw: string): string | null {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))? ?(Z|[+-]\d{2}:?\d{2})$/.exec(
      raw,
    );
  if (!m) return null;
  const [, year, month, day, hour, minute, second, fraction = "", offset] = m;
  const y = Number(year),
    mo = Number(month),
    d = Number(day),
    h = Number(hour),
    mi = Number(minute),
    s = Number(second);
  const local = new Date(0);
  local.setUTCFullYear(y, mo - 1, d);
  local.setUTCHours(h, mi, s, Number(fraction.padEnd(3, "0")));
  if (
    local.getUTCFullYear() !== y ||
    local.getUTCMonth() !== mo - 1 ||
    local.getUTCDate() !== d ||
    h > 23 ||
    mi > 59 ||
    s > 59
  )
    return null;
  const zone = offset === "Z" ? "+0000" : offset.replace(":", "");
  const zh = Number(zone.slice(1, 3)),
    zm = Number(zone.slice(3));
  if (zh > 14 || zm > 59 || (zh === 14 && zm !== 0)) return null;
  return new Date(
    local.getTime() - (zone[0] === "-" ? -1 : 1) * (zh * 60 + zm) * 60_000,
  ).toISOString();
}
export const emailShape = (raw: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
// Shopify's Excel-safe export prefixes numeric IDs/phones with an apostrophe.
// Decode this explicit lexical wrapper only; retain raw in every source record.
export const sourceIdentifier = (raw: string) =>
  /^'\d+$/.test(raw) ? raw.slice(1) : raw;
// Lookup hints only, NEVER corrections, verification or automatic account links.
export const emailHint = (raw: string) => raw.trim().toLowerCase();
export const phoneHint = (raw: string) => {
  const text = raw.trim();
  return (/^'\+?\d+$/.test(text) ? text.slice(1) : text).replace(
    /[\s().-]/g,
    "",
  );
};
export const phoneShape = (raw: string) => /^\+?\d{7,15}$/.test(phoneHint(raw));

export type Table =
  | "source_file"
  | "raw_record"
  | "customer"
  | "contact"
  | "address"
  | "consent"
  | "order"
  | "order_amount"
  | "order_item"
  | "shipping"
  | "transaction"
  | "candidate"
  | "issue";
export type StageRow = {
  table: Table;
  key: string;
  data: Record<string, unknown>;
};
export type Issue = {
  code: string;
  recordKeys: string[];
  severity: "info" | "review" | "block";
};
export type Plan = {
  schemaVersion: 1;
  batchKey: string;
  rows: StageRow[];
  issues: Issue[];
  summary: Record<string, number>;
};
