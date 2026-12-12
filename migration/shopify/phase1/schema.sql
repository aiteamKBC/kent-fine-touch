-- DESIGN ONLY. Never run against an operational database or public schema.
-- Provision a dedicated database/role, TLS, encrypted storage/backups and audit
-- access first. Do not grant this role access to commerce or authentication.
BEGIN;
CREATE SCHEMA IF NOT EXISTS migration_phase1;
REVOKE ALL ON SCHEMA migration_phase1 FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA migration_phase1 REVOKE ALL ON TABLES FROM PUBLIC;

CREATE TABLE IF NOT EXISTS migration_phase1.import_batch (
  id text PRIMARY KEY, signature text NOT NULL, schema_version integer NOT NULL CHECK (schema_version = 1)
);
CREATE TABLE IF NOT EXISTS migration_phase1.source_file (
  id text PRIMARY KEY, kind text NOT NULL, file_name text NOT NULL, sha256 text NOT NULL,
  byte_count bigint NOT NULL, headers jsonb NOT NULL, payload_hash text NOT NULL, payload jsonb NOT NULL,
  UNIQUE(kind, sha256)
);
CREATE TABLE IF NOT EXISTS migration_phase1.batch_source_file (
  batch_id text REFERENCES migration_phase1.import_batch(id),
  source_file_id text REFERENCES migration_phase1.source_file(id), PRIMARY KEY(batch_id, source_file_id)
);
CREATE TABLE IF NOT EXISTS migration_phase1.source_record (
  id text PRIMARY KEY, source_file_id text NOT NULL REFERENCES migration_phase1.source_file(id),
  record_number integer NOT NULL CHECK (record_number >= 2), cells jsonb NOT NULL,
  payload_hash text NOT NULL, payload jsonb NOT NULL, UNIQUE(source_file_id, record_number)
);
CREATE TABLE IF NOT EXISTS migration_phase1.customer_snapshot (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  source_record_id text NOT NULL REFERENCES migration_phase1.source_record(id), stable_identity text,
  source_customer_id text, source_customer_id_raw text, first_name text, last_name text,
  total_spent_raw text, total_spent_value numeric, total_spent_currency_raw text,
  total_orders_raw text, account_state text NOT NULL CHECK (account_state = 'inactive_imported'),
  payload_hash text NOT NULL, payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS migration_phase1.customer_contact (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  customer_id text NOT NULL REFERENCES migration_phase1.customer_snapshot(id),
  source_record_id text NOT NULL REFERENCES migration_phase1.source_record(id), kind text NOT NULL,
  raw_value text NOT NULL, lookup_hint text, syntax_valid boolean NOT NULL, verified boolean NOT NULL CHECK (verified = false),
  payload_hash text NOT NULL, payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS migration_phase1.historical_order (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  source_order_id text, stable_identity text, source_name text, currency_raw text,
  financial_status_raw text, fulfillment_status_raw text,
  customer_id text REFERENCES migration_phase1.customer_snapshot(id),
  created_at timestamptz, created_at_raw text, paid_at timestamptz, paid_at_raw text,
  fulfilled_at timestamptz, fulfilled_at_raw text, cancelled_at timestamptz, cancelled_at_raw text,
  payload_hash text NOT NULL, payload jsonb NOT NULL, CHECK (customer_id IS NULL)
);
CREATE TABLE IF NOT EXISTS migration_phase1.address_snapshot (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  customer_id text REFERENCES migration_phase1.customer_snapshot(id),
  order_id text REFERENCES migration_phase1.historical_order(id), purpose text NOT NULL,
  name_raw text, company_raw text, address1_raw text, address2_raw text, city_raw text,
  province_raw text, country_raw text, postal_code_raw text, phone_raw text,
  payload_hash text NOT NULL, payload jsonb NOT NULL,
  CHECK ((customer_id IS NULL) <> (order_id IS NULL))
);
CREATE TABLE IF NOT EXISTS migration_phase1.consent_snapshot (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  customer_id text REFERENCES migration_phase1.customer_snapshot(id), order_id text REFERENCES migration_phase1.historical_order(id),
  channel text NOT NULL, raw_value text, source_state text NOT NULL,
  sending_allowed boolean NOT NULL CHECK (sending_allowed = false),
  payload_hash text NOT NULL, payload jsonb NOT NULL,
  CHECK ((customer_id IS NULL) <> (order_id IS NULL))
);
CREATE TABLE IF NOT EXISTS migration_phase1.order_amount (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  order_id text NOT NULL REFERENCES migration_phase1.historical_order(id), field text NOT NULL,
  currency_raw text, amount_raw text, amount_value numeric, payload_hash text NOT NULL, payload jsonb NOT NULL,
  UNIQUE(order_id, field)
);
CREATE TABLE IF NOT EXISTS migration_phase1.order_item (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  order_id text NOT NULL REFERENCES migration_phase1.historical_order(id),
  source_record_id text NOT NULL REFERENCES migration_phase1.source_record(id), ordinal integer NOT NULL,
  fingerprint text NOT NULL, historical_name text, historical_sku text, historical_vendor text,
  quantity_raw text, quantity_value numeric, unit_price_raw text, unit_price_value numeric,
  discount_raw text, discount_value numeric, compare_at_raw text, compare_at_value numeric, currency_raw text,
  product_id text, variant_id text, payload_hash text NOT NULL, payload jsonb NOT NULL,
  UNIQUE(order_id, ordinal), CHECK (product_id IS NULL AND variant_id IS NULL)
);
CREATE TABLE IF NOT EXISTS migration_phase1.shipping_snapshot (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  order_id text NOT NULL REFERENCES migration_phase1.historical_order(id), method_raw text,
  fulfillment_status_raw text, fulfilled_at_raw text, shipment_id text, tracking_number text,
  payload_hash text NOT NULL, payload jsonb NOT NULL, CHECK (shipment_id IS NULL AND tracking_number IS NULL)
);
CREATE TABLE IF NOT EXISTS migration_phase1.payment_observation (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  source_record_id text NOT NULL REFERENCES migration_phase1.source_record(id),
  order_id text REFERENCES migration_phase1.historical_order(id), source_order_id text, source_name text,
  source_transaction_id text, fingerprint text NOT NULL, kind_raw text, status_raw text,
  currency_raw text, amount_raw text, amount_value numeric, created_at timestamptz, created_at_raw text,
  gateway_raw text, payment_method_raw text, card_type_raw text,
  payload_hash text NOT NULL, payload jsonb NOT NULL, CHECK (source_transaction_id IS NULL)
);
CREATE TABLE IF NOT EXISTS migration_phase1.relationship_candidate (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  subject_kind text NOT NULL, subject_key text NOT NULL, target_key text NOT NULL, evidence_class text NOT NULL,
  approved boolean NOT NULL CHECK (approved = false), payload_hash text NOT NULL, payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS migration_phase1.validation_issue (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  code text NOT NULL, severity text NOT NULL CHECK (severity IN ('info', 'review', 'block')),
  payload_hash text NOT NULL, payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS migration_phase1.order_source_record (
  order_id text REFERENCES migration_phase1.historical_order(id),
  source_record_id text REFERENCES migration_phase1.source_record(id), PRIMARY KEY(order_id, source_record_id)
);
CREATE TABLE IF NOT EXISTS migration_phase1.issue_source_record (
  issue_id text REFERENCES migration_phase1.validation_issue(id),
  source_record_id text REFERENCES migration_phase1.source_record(id), PRIMARY KEY(issue_id, source_record_id)
);
-- Importer never writes owner decisions; review does not modify source snapshots.
CREATE TABLE IF NOT EXISTS migration_phase1.owner_resolution (
  id text PRIMARY KEY, batch_id text NOT NULL REFERENCES migration_phase1.import_batch(id),
  candidate_id text REFERENCES migration_phase1.relationship_candidate(id), decision text NOT NULL,
  actor_id text NOT NULL, decided_at timestamptz NOT NULL, evidence_reference text NOT NULL
);
REVOKE ALL ON ALL TABLES IN SCHEMA migration_phase1 FROM PUBLIC;
COMMIT;
