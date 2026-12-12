import { decimal, digest, type Plan, type StageRow } from "./core";
import { validatePlan } from "./staging";

/** Inject an isolated, least-privilege staging connection. No driver, URL,
 * credentials, production schema, mailer, payment or fulfillment dependency.
 */
export type StagingConnection = {
  query(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
};
const names = {
  source_file: "source_file",
  raw_record: "source_record",
  customer: "customer_snapshot",
  contact: "customer_contact",
  address: "address_snapshot",
  consent: "consent_snapshot",
  order: "historical_order",
  order_amount: "order_amount",
  order_item: "order_item",
  shipping: "shipping_snapshot",
  transaction: "payment_observation",
  candidate: "relationship_candidate",
  issue: "validation_issue",
} as const;
const globalTables = new Set(["source_file", "raw_record"]);
type Columns = Record<string, unknown>;
function columns(row: StageRow): Columns {
  const d = row.data;
  switch (row.table) {
    case "source_file":
      return {
        kind: d.kind,
        file_name: d.name,
        sha256: d.sha256,
        byte_count: d.bytes,
        headers: JSON.stringify(d.headers),
      };
    case "raw_record":
      return {
        source_file_id: d.fileKey,
        record_number: d.recordNumber,
        cells: JSON.stringify(d.values),
      };
    case "customer":
      return {
        source_record_id: d.rawRecordKey,
        stable_identity: d.stableIdentity,
        source_customer_id: d.sourceCustomerId,
        source_customer_id_raw: d.sourceCustomerIdRaw,
        first_name: d.firstName,
        last_name: d.lastName,
        total_spent_raw: d.totalSpentRaw,
        total_spent_value: decimal(d.totalSpentRaw as string)
          ? d.totalSpentRaw
          : null,
        total_spent_currency_raw: d.totalSpentCurrencyRaw,
        total_orders_raw: d.totalOrdersRaw,
        account_state: d.accountState,
      };
    case "contact":
      return {
        customer_id: d.customerKey,
        source_record_id: d.rawRecordKey,
        kind: d.kind,
        raw_value: d.raw,
        lookup_hint: d.lookupHint,
        syntax_valid: d.syntaxValid,
        verified: false,
      };
    case "address": {
      const f = d.fields as Record<string, string>,
        prefix =
          d.ownerKind === "customer_default"
            ? "Default Address "
            : d.ownerKind === "order_billing"
              ? "Billing "
              : "Shipping ";
      return {
        customer_id: d.ownerKind === "customer_default" ? d.ownerKey : null,
        order_id: d.ownerKind === "customer_default" ? null : d.ownerKey,
        purpose: d.ownerKind,
        name_raw: f[prefix + "Name"] || null,
        company_raw: f[prefix + "Company"] || null,
        address1_raw: f[prefix + "Address1"] || null,
        address2_raw: f[prefix + "Address2"] || null,
        city_raw: f[prefix + "City"] || null,
        province_raw:
          f[
            prefix +
              (d.ownerKind === "customer_default"
                ? "Province Code"
                : "Province")
          ] || null,
        country_raw:
          f[
            prefix +
              (d.ownerKind === "customer_default" ? "Country Code" : "Country")
          ] || null,
        postal_code_raw: f[prefix + "Zip"] || null,
        phone_raw: f[prefix + "Phone"] || null,
      };
    }
    case "consent":
      return {
        customer_id: d.ownerKind === "customer" ? d.ownerKey : null,
        order_id: d.ownerKind === "order" ? d.ownerKey : null,
        channel: d.channel,
        raw_value: d.raw,
        source_state: d.state,
        sending_allowed: false,
      };
    case "order":
      return {
        source_order_id: d.sourceOrderId,
        stable_identity: d.stableIdentity,
        source_name: d.nameRaw,
        currency_raw: d.currencyRaw,
        financial_status_raw: d.financialStatusRaw,
        fulfillment_status_raw: d.fulfillmentStatusRaw,
        customer_id: null,
        created_at: (d.created as { iso: string | null }).iso,
        created_at_raw: (d.created as { raw: string }).raw,
        paid_at_raw: (d.paid as { raw: string }).raw,
        paid_at: (d.paid as { iso: string | null }).iso,
        fulfilled_at_raw: (d.fulfilled as { raw: string }).raw,
        fulfilled_at: (d.fulfilled as { iso: string | null }).iso,
        cancelled_at_raw: (d.cancelled as { raw: string }).raw,
        cancelled_at: (d.cancelled as { iso: string | null }).iso,
      };
    case "order_amount":
      return {
        order_id: d.orderKey,
        field: d.field,
        currency_raw: d.currencyRaw,
        amount_raw: d.raw,
        amount_value: d.decimalText,
      };
    case "order_item":
      return {
        order_id: d.orderKey,
        source_record_id: d.rawRecordKey,
        ordinal: d.ordinal,
        fingerprint: d.fingerprint,
        historical_name: d.historicalNameRaw,
        historical_sku: d.historicalSkuRaw,
        historical_vendor: d.historicalVendorRaw,
        quantity_raw: d.quantityRaw,
        quantity_value: /^[1-9]\d*$/.test(d.quantityRaw as string)
          ? d.quantityRaw
          : null,
        unit_price_raw: d.unitPriceRaw,
        unit_price_value: decimal(d.unitPriceRaw as string)
          ? d.unitPriceRaw
          : null,
        discount_raw: d.lineDiscountRaw,
        discount_value: decimal(d.lineDiscountRaw as string)
          ? d.lineDiscountRaw
          : null,
        compare_at_raw: d.compareAtRaw,
        compare_at_value: decimal(d.compareAtRaw as string)
          ? d.compareAtRaw
          : null,
        currency_raw: d.currencyRaw,
        product_id: null,
        variant_id: null,
      };
    case "shipping":
      return {
        order_id: d.orderKey,
        method_raw: d.methodRaw,
        fulfillment_status_raw: d.fulfillmentStatusRaw,
        fulfilled_at_raw: d.fulfilledAtRaw,
        shipment_id: null,
        tracking_number: null,
      };
    case "transaction":
      return {
        source_record_id: d.rawRecordKey,
        order_id: d.orderKey,
        source_order_id: d.sourceOrderId,
        source_name: d.sourceName,
        source_transaction_id: null,
        fingerprint: d.fingerprint,
        kind_raw: d.kindRaw,
        status_raw: d.statusRaw,
        currency_raw: d.currencyRaw,
        amount_raw: d.amountRaw,
        amount_value: decimal(d.amountRaw as string) ? d.amountRaw : null,
        created_at: (d.created as { iso: string | null }).iso,
        created_at_raw: (d.created as { raw: string }).raw,
        gateway_raw: d.gatewayRaw,
        payment_method_raw: d.paymentMethodRaw,
        card_type_raw: d.cardTypeRaw,
      };
    case "candidate":
      return {
        subject_kind: d.subjectKind,
        subject_key: d.subjectKey,
        target_key: d.targetKey,
        evidence_class: d.evidenceClass,
        approved: false,
      };
    case "issue":
      return { code: d.code, severity: d.severity };
  }
}

export async function stagePostgres(plan: Plan, connection: StagingConnection) {
  validatePlan(plan);
  let inserted = 0,
    unchanged = 0,
    began = false;
  try {
    await connection.query("BEGIN");
    began = true;
    await connection.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [plan.batchKey],
    );
    const signature = digest(JSON.stringify(plan));
    const batch = await connection.query(
      "SELECT signature FROM migration_phase1.import_batch WHERE id = $1 FOR UPDATE",
      [plan.batchKey],
    );
    if (batch.rows.length && batch.rows[0].signature !== signature)
      throw new Error("BATCH_CONTENT_CONFLICT");
    await connection.query(
      "INSERT INTO migration_phase1.import_batch (id, signature, schema_version) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
      [plan.batchKey, signature, plan.schemaVersion],
    );
    for (const row of plan.rows) {
      // All identifiers come from code constants, never source cells.
      const table = `migration_phase1.${names[row.table]}`;
      const payload = JSON.stringify(row.data),
        payloadHash = digest(payload);
      const values: Columns = {
        id: row.key,
        ...(globalTables.has(row.table) ? {} : { batch_id: plan.batchKey }),
        ...columns(row),
        payload_hash: payloadHash,
        payload,
      };
      const keys = Object.keys(values),
        parameters = Object.values(values).map((v) =>
          v === undefined ? null : v,
        );
      const result = await connection.query(
        `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) ON CONFLICT (id) DO NOTHING RETURNING id`,
        parameters,
      );
      if (result.rows.length) inserted++;
      else {
        const old = await connection.query(
          `SELECT payload_hash FROM ${table} WHERE id = $1`,
          [row.key],
        );
        if (old.rows[0]?.payload_hash !== payloadHash)
          throw new Error("IMMUTABLE_STAGING_CONFLICT");
        unchanged++;
      }
      if (row.table === "source_file")
        await connection.query(
          "INSERT INTO migration_phase1.batch_source_file (batch_id, source_file_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [plan.batchKey, row.key],
        );
      if (row.table === "order")
        for (const raw of row.data.rawRecordKeys as string[])
          await connection.query(
            "INSERT INTO migration_phase1.order_source_record (order_id, source_record_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [row.key, raw],
          );
      if (row.table === "issue")
        for (const raw of row.data.recordKeys as string[])
          await connection.query(
            "INSERT INTO migration_phase1.issue_source_record (issue_id, source_record_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [row.key, raw],
          );
    }
    await connection.query("COMMIT");
    return { inserted, unchanged };
  } catch (error) {
    if (began) await connection.query("ROLLBACK").catch(() => undefined);
    // SQL driver errors may contain customer/amount values. Do not propagate them.
    if (
      error instanceof Error &&
      ["BATCH_CONTENT_CONFLICT", "IMMUTABLE_STAGING_CONFLICT"].includes(
        error.message,
      )
    )
      throw error;
    throw new Error("STAGING_DATABASE_WRITE_FAILED");
  }
}
