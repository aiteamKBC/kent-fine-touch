import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { parseCatalog } from "../../migration/shopify/parser";
import {
  FILES,
  decimal,
  digest,
  equals,
  readSource,
  requiredHeaders,
  sourceDate,
  sourceIdentifier,
  phoneHint,
  sum,
  type Row,
  type SourceKind,
  type SourceFile,
  type Plan,
} from "../../migration/shopify/phase1/core";
import {
  preparePlan,
  type CatalogIdentity,
} from "../../migration/shopify/phase1/audit";
import { arabicReport } from "../../migration/shopify/phase1/report";
import {
  decryptPlan,
  encryptPlan,
  MemoryStagingStore,
  validatePlan,
} from "../../migration/shopify/phase1/staging";
import {
  stagePostgres,
  type StagingConnection,
} from "../../migration/shopify/phase1/postgres";

// All writable state is in memory. No server, database, fixture cleanup, email,
// payment, fulfillment or mutation of actual exports occurs in these tests.
function csv(kind: SourceKind, rows: Row[]): SourceFile {
  const columns = [
    ...new Set([
      ...requiredHeaders[kind],
      ...rows.flatMap((r) => Object.keys(r)),
    ]),
  ];
  const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const content = [columns, ...rows.map((r) => columns.map((k) => r[k] || ""))]
    .map((r) => r.map(escape).join(","))
    .join("\r\n");
  return readSource(kind, Buffer.from("\ufeff" + content));
}
const customer = (changes: Row = {}): Row => ({
  "Customer ID": "'90071992547409931234",
  "First Name": "Synthetic",
  "Last Name": "Customer",
  Email: "synthetic@example.test",
  Phone: "'+201001234567",
  "Default Address Phone": "'01001234567",
  "Default Address Address1": "Synthetic street",
  "Default Address City": "Synthetic city",
  "Default Address Country Code": "EG",
  "Accepts Email Marketing": "yes",
  "Accepts SMS Marketing": "no",
  "Accepts WhatsApp Marketing": "no",
  "Total Orders": "1",
  "Total Spent": "9007199254740993.0001",
  ...changes,
});
const order = (changes: Row = {}): Row => ({
  Id: "1001",
  Name: "#synthetic-1",
  Email: "synthetic@example.test",
  Phone: "+201001234567",
  Currency: "EGP",
  "Created at": "2025-01-02 10:00:00 +0200",
  "Paid at": "2025-01-02 10:01:00 +0200",
  "Fulfilled at": "",
  "Cancelled at": "",
  "Financial Status": "paid",
  "Fulfillment Status": "unfulfilled",
  "Accepts Marketing": "yes",
  Subtotal: "0.30",
  Shipping: "0",
  Taxes: "0",
  Total: "0.30",
  "Discount Amount": "0",
  "Refunded Amount": "0",
  "Outstanding Balance": "0",
  "Lineitem name": "منتج أصلي",
  "Lineitem price": "0.10",
  "Lineitem quantity": "3",
  "Lineitem sku": "SYNTHETIC",
  "Lineitem discount": "0",
  "Shipping Method": "unconfigured historical method",
  ...changes,
});
const transaction = (changes: Row = {}): Row => ({
  Order: "1001",
  Name: "#synthetic-1",
  Kind: "sale",
  Gateway: "synthetic",
  Status: "success",
  Amount: "0.30",
  Currency: "EGP",
  "Created At": "2025-01-02 10:01:00 +0200",
  "Card Type": "",
  "Payment Method": "synthetic",
  ...changes,
});
const catalog: CatalogIdentity[] = [
  {
    id: "existing_product",
    handle: "existing-handle",
    title: { ar: "منتج أصلي" },
    variants: [
      {
        id: "existing_variant",
        sku: "SYNTHETIC",
        options: [{ name: "Title", value: "Default Title" }],
      },
    ],
  },
];
function fixture(c = [customer()], o = [order()], t = [transaction()]) {
  return [
    csv("customers", c),
    csv("orders", o),
    csv("transactions", t),
    csv("products", [
      {
        Handle: "existing-handle",
        Title: "منتج أصلي",
        "Variant SKU": "SYNTHETIC",
        "Variant Price": "999",
        "Option1 Name": "Title",
        "Option1 Value": "Default Title",
      },
    ]),
  ];
}
const plan = (c?: Row[], o?: Row[], t?: Row[]) =>
  preparePlan(fixture(c, o, t), catalog);
const count = (p: Plan, key: string) => p.summary[key] || 0;

test("UTF-8 BOM, quotes, multiline notes, blank cells and Excel-safe numeric wrappers preserve exact source", () => {
  const value = customer({ Note: 'سطر عربي\n"quoted", synthetic note' });
  const file = csv("customers", [value]);
  assert.equal(file.records[0].row.Note, value.Note);
  assert.equal(file.records[0].row["Customer ID"], value["Customer ID"]);
  assert.equal(sourceIdentifier(value["Customer ID"]), "90071992547409931234");
  assert.equal(sourceIdentifier("'not-an-id"), "'not-an-id");
  assert.equal(phoneHint("'+201001234567"), "+201001234567");
  assert.notEqual(phoneHint("'01001234567"), phoneHint("'+201001234567"));
});

test("invalid UTF-8, CSV widths, duplicate and missing headers fail with redacted codes", () => {
  assert.throws(
    () => readSource("customers", Buffer.from([0xff, 0xfe])),
    /INVALID_UTF8/,
  );
  assert.throws(
    () =>
      readSource("customers", Buffer.from('a,b\n"sensitive@example.test",1,2')),
    (error) =>
      error instanceof Error && error.message === "INVALID_CSV_STRUCTURE",
  );
  assert.throws(
    () => readSource("customers", Buffer.from("Email,Email\na,b")),
    /INVALID_CSV_HEADERS/,
  );
  assert.throws(
    () => readSource("customers", Buffer.from("Email\na")),
    /MISSING_REQUIRED_HEADERS/,
  );
});

test("arbitrary-precision money never rounds, treats missing as unknown or converts currencies", () => {
  assert.ok(
    equals(sum([decimal("0.10")!, decimal("0.20")!]), decimal("0.30")!),
  );
  assert.equal(decimal("9007199254740993.0001")?.units, 90071992547409930001n);
  for (const bad of ["", "1,000", "1e3", "NaN", " 1.0"])
    assert.equal(decimal(bad), null);
  const p = plan();
  assert.equal(count(p, "transactionNetMatchesOrderNet"), 1);
  assert.equal(
    p.rows.find((r) => r.table === "customer")?.data.totalSpentRaw,
    "9007199254740993.0001",
  );
});

test("timestamp offsets and raw dates are preserved; unzoned and impossible dates are quarantined", () => {
  assert.equal(
    sourceDate("2025-01-02 10:00:00 +0200"),
    "2025-01-02T08:00:00.000Z",
  );
  assert.equal(
    sourceDate("2025-01-02T10:00:00+02:00"),
    "2025-01-02T08:00:00.000Z",
  );
  for (const raw of [
    "2025-02-30 10:00:00 +0200",
    "2025-01-02 10:00:00",
    "2025-01-02 24:00:00 +0200",
    "2025-01-02 10:00:00 +1460",
  ])
    assert.equal(sourceDate(raw), null);
  const p = plan(undefined, [order({ "Created at": "2025-01-02 10:00:00" })]);
  assert.equal(count(p, "issue.INVALID_OR_UNZONED_DATE"), 1);
});

test("order continuation rows require a unique source name-ID relationship and retain every item", () => {
  const second = order({
    Id: "",
    "Lineitem name": "Historical other item",
    Currency: "",
    Total: "",
    Subtotal: "",
    Shipping: "",
    Taxes: "",
    "Financial Status": "",
    "Lineitem quantity": "1",
  });
  const p = plan(undefined, [order(), second]);
  assert.equal(count(p, "orders"), 1);
  assert.equal(count(p, "orderItems"), 2);
  assert.equal(count(p, "orderContinuationRowsLinkedByUniqueName"), 1);
  const bad = plan(undefined, [order(), order({ Id: "1002" }), second]);
  assert.ok(count(bad, "issue.ORDER_NAME_MAPS_TO_MULTIPLE_IDS") > 0);
  assert.ok(count(bad, "issue.ORDER_ID_UNRESOLVED") > 0);
});

test("conflicting order fields, duplicate customer IDs and contacts are not silently selected or merged", () => {
  const p = plan(
    [customer(), customer({ "First Name": "Other synthetic" })],
    [order(), order({ Currency: "USD" })],
  );
  assert.equal(count(p, "customers"), 2);
  assert.equal(count(p, "issue.DUPLICATE_CUSTOMER_ID"), 1);
  assert.equal(count(p, "duplicateEmail.groups"), 1);
  assert.equal(count(p, "customerOrderLink.ambiguous"), 1);
  assert.equal(p.rows.find((r) => r.table === "order")?.data.currencyRaw, "");
  assert.ok(count(p, "issue.CONFLICTING_ORDER_HEADER") > 0);
});

test("email/phone reconciliation is proposal-only and conflicting recipient evidence cannot claim an account", () => {
  const p = plan(
    [
      customer(),
      customer({
        "Customer ID": "2",
        Email: "other@example.test",
        Phone: "+201111111111",
        "Default Address Phone": "",
      }),
    ],
    [order({ Phone: "+201111111111" })],
  );
  assert.equal(count(p, "customerOrderLink.conflicting_contact"), 1);
  assert.equal(p.rows.find((r) => r.table === "order")?.data.customerKey, null);
  assert.ok(
    p.rows
      .filter((r) => r.table === "candidate")
      .every((r) => r.data.approved === false),
  );
  assert.ok(
    p.rows
      .filter((r) => r.table === "consent")
      .every((r) => r.data.sendingAllowed === false),
  );
  assert.ok(
    p.rows
      .filter((r) => r.table === "contact")
      .every((r) => r.data.verified === false),
  );
});

test("missing contacts/consent remain unknown and never become invented phone login or marketing permission", () => {
  const p = plan([
    customer({
      Email: "",
      Phone: "",
      "Default Address Phone": "",
      "Accepts SMS Marketing": "yes",
      "Accepts WhatsApp Marketing": "",
    }),
  ]);
  assert.equal(count(p, "customerNoContact"), 1);
  assert.equal(count(p, "activationEmailCandidates"), 0);
  assert.equal(count(p, "consent.whatsapp.unknown"), 1);
  assert.ok(count(p, "grantedConsentWithoutUsableContact") > 0);
});

test("historical product text, SKU, prices and quantities survive different catalog information; SKU is never identity", () => {
  const p = plan();
  const item = p.rows.find((r) => r.table === "order_item")!;
  assert.equal(item.data.historicalNameRaw, "منتج أصلي");
  assert.equal(item.data.unitPriceRaw, "0.10");
  assert.equal(item.data.productId, null);
  assert.equal(item.data.variantId, null);
  assert.equal(count(p, "itemLink.exact_title_option_candidate"), 1);
  const changed = plan(undefined, [
    order({ "Lineitem name": "Unknown historical title" }),
  ]);
  assert.equal(count(changed, "itemLink.sku_only_unverified"), 1);
  const conflict = plan(undefined, [
    order({ "Lineitem sku": "different-sku" }),
  ]);
  assert.equal(count(conflict, "itemLink.title_sku_conflict"), 1);
});

test("same-looking items and payment rows are retained independently and flagged, never deduplicated by amount", () => {
  const p = plan(undefined, [order(), order()], [transaction(), transaction()]);
  assert.equal(count(p, "orderItems"), 2);
  assert.equal(count(p, "transactions"), 2);
  assert.equal(count(p, "duplicateItemGroups"), 1);
  assert.equal(count(p, "duplicateTransactionGroups"), 1);
  assert.equal(count(p, "ordersWithMultipleSuccessfulCaptures"), 1);
});

test("pending, authorization and void do not count as money; successful refunds and missing/cross-currency links are audited", () => {
  const p = plan(
    undefined,
    [order({ "Refunded Amount": "0.10" })],
    [
      transaction(),
      transaction({ Kind: "refund", Amount: "0.10" }),
      transaction({ Kind: "void", Amount: "99" }),
      transaction({ Status: "pending", Amount: "99" }),
    ],
  );
  assert.equal(count(p, "transactionNetMatchesOrderNet"), 1);
  const bad = plan(undefined, undefined, [
    transaction({ Order: "missing" }),
    transaction({ Currency: "USD" }),
  ]);
  assert.equal(count(bad, "transactionsWithoutOrder"), 1);
  assert.equal(count(bad, "transactionCurrencyConflicts"), 1);
  const missing = plan(undefined, undefined, []);
  assert.equal(count(missing, "ordersWithoutTransactions"), 1);
});

test("financial diagnostic differences never rewrite original totals or subtract a discount twice", () => {
  const p = plan(undefined, [
    order({ Subtotal: "0.30", Total: "0.30", "Discount Amount": "0.10" }),
  ]);
  assert.equal(count(p, "orderTotalMatchesSubtotalShippingTax"), 1);
  assert.equal(count(p, "orderTotalMatchesAdditionalDiscountFormula"), 0);
  assert.equal(
    p.rows.find((r) => r.table === "order_amount" && r.data.field === "Total")
      ?.data.raw,
    "0.30",
  );
});

test("staging is transactional and idempotent; new snapshots preserve old records and separate owner decisions", () => {
  const p = plan(),
    stage = new MemoryStagingStore();
  const first = stage.apply(p);
  assert.equal(stage.apply(p).inserted, 0);
  assert.equal(stage.size, first.inserted);
  stage.decisions.set("owner-only", {
    approved: true,
    note: "Synthetic reviewed decision",
  });
  const bad = structuredClone(p);
  bad.rows[bad.rows.length - 1].data.changed = true;
  assert.throws(() => stage.apply(bad), /BATCH_CONTENT_CONFLICT/);
  assert.equal(stage.size, first.inserted);
  const next = plan([customer({ Note: "New snapshot" })]);
  assert.ok(stage.apply(next).inserted > 0);
  assert.equal(stage.decisions.get("owner-only")?.approved, true);
  assert.equal(
    p.rows.find((r) => r.table === "customer")?.data.stableIdentity,
    next.rows.find((r) => r.table === "customer")?.data.stableIdentity,
  );
  assert.deepEqual(preparePlan([...fixture()].reverse(), catalog), p);
});

test("staging rejects broken provenance, key collisions and unapproved account/relationship activation", () => {
  const p = plan();
  const broken = structuredClone(p);
  broken.rows.find((r) => r.table === "contact")!.data.customerKey = "missing";
  assert.throws(() => validatePlan(broken), /MISSING_STAGING_RELATIONSHIP/);
  const collision = structuredClone(p);
  collision.rows.push(collision.rows[0]);
  assert.throws(() => validatePlan(collision), /DUPLICATE_STAGING_KEY/);
  const activation = structuredClone(p);
  activation.rows.find((r) => r.table === "candidate")!.data.approved = true;
  assert.throws(
    () => validatePlan(activation),
    /UNAPPROVED_STAGING_ACTIVATION/,
  );
});

test("optional staging payload is authenticated encryption; wrong keys or tampering fail without private details", () => {
  const p = plan(),
    key = randomBytes(32),
    encrypted = encryptPlan(p, key);
  assert.ok(!encrypted.includes("synthetic@example.test"));
  assert.ok(!encrypted.includes("9007199254740993.0001"));
  assert.deepEqual(decryptPlan(encrypted, key), p);
  assert.throws(
    () => decryptPlan(encrypted, randomBytes(32)),
    /STAGING_DECRYPTION_FAILED/,
  );
  const bad = JSON.parse(encrypted);
  bad.tag = Buffer.alloc(16).toString("base64");
  assert.throws(
    () => decryptPlan(JSON.stringify(bad), key),
    /STAGING_DECRYPTION_FAILED/,
  );
  assert.throws(
    () => encryptPlan(p, Buffer.alloc(4)),
    /INVALID_ENCRYPTION_KEY/,
  );
});

test("Arabic report contains aggregate counts only, with no source contact, identifiers, notes or amounts", () => {
  const p = plan(),
    output = arabicReport(p, fixture(), {
      files: 4,
      ignored: 4,
      tracked: 0,
      history: 0,
      unchanged: 4,
      identityProductDifferences: 0,
      identityVariantDifferences: 0,
      identityBaselineAvailable: true,
    });
  for (const secret of [
    "synthetic@example.test",
    "201001234567",
    "90071992547409931234",
    "9007199254740993.0001",
    "Synthetic street",
    "#synthetic-1",
  ])
    assert.ok(!output.includes(secret));
  assert.match(output, /غير معتمدة للاستيراد التشغيلي/);
});

class FakeStagingConnection implements StagingConnection {
  records = new Map<string, Record<string, unknown>>();
  calls: { sql: string; values: unknown[] }[] = [];
  failAt = Infinity;
  private next = new Map<string, Record<string, unknown>>();
  async query(sql: string, values: unknown[] = []) {
    this.calls.push({ sql, values });
    if (this.calls.length === this.failAt)
      throw new Error("synthetic-private@example.test secret amount");
    if (sql === "BEGIN") {
      this.next = new Map(this.records);
      return { rows: [] };
    }
    if (sql === "COMMIT") {
      this.records = this.next;
      return { rows: [] };
    }
    if (sql === "ROLLBACK") {
      this.next = new Map(this.records);
      return { rows: [] };
    }
    const selection =
      /^SELECT (signature|payload_hash) FROM (migration_phase1\.\w+) WHERE/.exec(
        sql,
      );
    if (selection) {
      const row = this.next.get(`${selection[2]}:${values[0]}`);
      return { rows: row ? [row] : [] };
    }
    const insertion = /^INSERT INTO (migration_phase1\.\w+) \(([^)]+)\)/.exec(
      sql,
    );
    if (
      insertion &&
      (sql.includes("RETURNING id") || insertion[1].endsWith(".import_batch"))
    ) {
      const data = Object.fromEntries(
        insertion[2].split(", ").map((name, i) => [name, values[i]]),
      );
      const key = `${insertion[1]}:${data.id}`;
      if (this.next.has(key)) return { rows: [] };
      this.next.set(key, data);
      return { rows: [{ id: data.id }] };
    }
    return { rows: [] };
  }
}

test("PostgreSQL adapter uses only isolated schema and parameters, preserves decisions and replays idempotently", async () => {
  const p = plan([customer({ "First Name": "'); DROP TABLE users; --" })]);
  const client = new FakeStagingConnection();
  const first = await stagePostgres(p, client),
    second = await stagePostgres(p, client);
  assert.equal(first.inserted, p.rows.length);
  assert.equal(second.inserted, 0);
  assert.equal(second.unchanged, p.rows.length);
  assert.ok(
    client.calls.every(
      (c) =>
        !c.sql.includes("DROP TABLE") &&
        !c.sql.includes("synthetic@example.test"),
    ),
  );
  assert.ok(client.calls.some((c) => c.sql.includes("pg_advisory_xact_lock")));
  assert.ok(
    client.calls.every((c) => !/INSERT INTO.*owner_resolution/.test(c.sql)),
  );
});

test("PostgreSQL adapter rolls back atomically and sanitizes driver failures, including connection failures", async () => {
  const client = new FakeStagingConnection();
  client.failAt = 8;
  await assert.rejects(
    stagePostgres(plan(), client),
    /^Error: STAGING_DATABASE_WRITE_FAILED$/,
  );
  assert.equal(client.records.size, 0);
  assert.equal(client.calls.at(-1)?.sql, "ROLLBACK");
  const unavailable = new FakeStagingConnection();
  unavailable.failAt = 1;
  await assert.rejects(
    stagePostgres(plan(), unavailable),
    /^Error: STAGING_DATABASE_WRITE_FAILED$/,
  );
});

test("actual four exports reconcile read-only, remain Git-excluded and retain every raw record without logging private data", async () => {
  const sources = await Promise.all(
    (Object.keys(FILES) as SourceKind[]).map(async (kind) => {
      const filename = `migration/shopify/${FILES[kind]}`,
        bytes = await readFile(filename);
      assert.ok(
        execFileSync("git", ["check-ignore", "--no-index", "--", filename], {
          encoding: "utf8",
        }).trim(),
      );
      assert.equal(
        execFileSync("git", ["ls-files", "--", filename], {
          encoding: "utf8",
        }).trim(),
        "",
      );
      return { filename, bytes, file: readSource(kind, bytes) };
    }),
  );
  const products = parseCatalog(
    new TextDecoder().decode(
      sources.find((s) => s.file.kind === "products")!.bytes,
    ),
  ).products;
  const p = preparePlan(
    sources.map((s) => s.file),
    products,
  );
  validatePlan(p);
  for (const [key, expected] of Object.entries({
    customers: 216,
    customerUniqueIds: 216,
    orders: 167,
    orderItems: 208,
    transactions: 243,
    transactionsLinkedByOrderId: 243,
    ordersWithoutTransactions: 4,
    "missingTransactionFinancialStatus.paid": 4,
    "itemLink.exact_title_option_candidate": 81,
    "itemLink.unmatched": 116,
    blockingIssues: 0,
  }))
    assert.equal(count(p, key), expected, key);
  assert.equal(p.rows.filter((r) => r.table === "raw_record").length, 2001);
  const stage = new MemoryStagingStore();
  stage.apply(p);
  assert.equal(stage.apply(p).inserted, 0);
  for (const source of sources) {
    assert.equal(digest(await readFile(source.filename)), source.file.hash);
    for (const record of source.file.records)
      assert.equal(
        digest(
          JSON.stringify(
            p.rows.find(
              (r) => r.table === "raw_record" && r.key === record.key,
            )!.data.values,
          ),
        ),
        digest(JSON.stringify(record.row)),
      );
  }
});
