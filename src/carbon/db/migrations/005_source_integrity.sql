-- 005_source_integrity.sql: Outbox WAITING_MAPPING, lease tokens, lot origins & v2 capabilities

DO $mig005$
DECLARE
  con record;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'carbon_operational_outbox'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE carbon_operational_outbox DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;

  ALTER TABLE carbon_operational_outbox
    ADD CONSTRAINT carbon_operational_outbox_status_check
    CHECK (status IN ('PENDING','PROCESSING','WAITING_MAPPING','PROCESSED','DLQ'));

  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'carbon_project_grants'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%capability%'
  LOOP
    EXECUTE format('ALTER TABLE carbon_project_grants DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;

  ALTER TABLE carbon_project_grants
    ADD CONSTRAINT carbon_project_grants_capability_check
    CHECK (capability IN (
      'PROJECT_MANAGER','MRV_ANALYST','MRV_REVIEWER','VERIFIER',
      'REGISTRY_OPERATOR','MARKET_RECONCILER','FINANCE_APPROVER','ESG_VIEWER',
      'SERVICE_VIEWER','PORTFOLIO_PUBLISHER','PACKET_APPROVER','SPONSOR_MANAGER'
    ));
END $mig005$;

ALTER TABLE carbon_operational_outbox
  ADD COLUMN IF NOT EXISTS waiting_since timestamptz,
  ADD COLUMN IF NOT EXISTS waiting_reason text,
  ADD COLUMN IF NOT EXISTS lease_token uuid,
  ADD COLUMN IF NOT EXISTS result_ref text,
  ADD COLUMN IF NOT EXISTS reprocessed_count integer NOT NULL DEFAULT 0 CHECK (reprocessed_count >= 0),
  ADD COLUMN IF NOT EXISTS last_reprocessed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_carbon_outbox_queue_v2
  ON carbon_operational_outbox (status, next_retry_at, id)
  WHERE status IN ('PENDING','PROCESSING','WAITING_MAPPING');

CREATE TABLE IF NOT EXISTS carbon_lot_origins (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  physical_lot_key text NOT NULL,
  active_lot_id uuid,
  active_revision integer NOT NULL DEFAULT 1 CHECK (active_revision > 0),
  active_quantity_gram bigint NOT NULL DEFAULT 0 CHECK (active_quantity_gram >= 0),
  parent_lot_id uuid,
  link_evidence_id uuid,
  conflict_gram bigint NOT NULL DEFAULT 0 CHECK (conflict_gram >= 0),
  reconciliation_status text NOT NULL DEFAULT 'OK'
    CHECK (reconciliation_status IN ('OK','CONFLICT_OVERALLOCATED','LINKED_SECONDARY','PENDING_LINK_REVIEW')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, physical_lot_key),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  FOREIGN KEY (tenant_id, active_lot_id) REFERENCES carbon_source_lots(tenant_id, id),
  FOREIGN KEY (tenant_id, parent_lot_id) REFERENCES carbon_source_lots(tenant_id, id),
  FOREIGN KEY (tenant_id, link_evidence_id) REFERENCES carbon_evidence(tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_carbon_lot_origins_conflict
  ON carbon_lot_origins (tenant_id, reconciliation_status)
  WHERE conflict_gram > 0 OR reconciliation_status <> 'OK';
