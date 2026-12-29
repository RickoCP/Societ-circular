-- SOCIET Carbon Migration 001: Foundation, Facility Registry, Source Traceability, Evidence, Audit, Outbox, Idempotency
-- Additive only. Does not modify or drop legacy societ_v2_* / societ_v3_* / societ_v7_* tables.

CREATE TABLE IF NOT EXISTS carbon_schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS carbon_facilities (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  organization_ref text NOT NULL,
  site_code text NOT NULL,
  name text NOT NULL,
  legal_operator text NOT NULL,
  lat double precision CHECK (lat IS NULL OR (lat BETWEEN -90 AND 90)),
  lng double precision CHECK (lng IS NULL OR (lng BETWEEN -180 AND 180)),
  timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  capacity_gram_day bigint CHECK (capacity_gram_day IS NULL OR capacity_gram_day > 0),
  active boolean NOT NULL DEFAULT true,
  legacy_tps_id text,
  reviewed_by varchar(64),
  reviewed_at timestamptz,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, site_code)
);

CREATE TABLE IF NOT EXISTS carbon_source_mappings (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  source_system text NOT NULL DEFAULT 'SOCIET_CIRCULAR',
  source_kind text NOT NULL CHECK (source_kind IN ('WEIGHING','BANK_DEPOSIT','BATCH_OUTPUT','RESIDUE','EXTERNAL_INTAKE','TPS_LEGACY')),
  legacy_id text NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING','ACTIVE','REVOKED','SUPERSEDED')),
  notes text,
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_source_mappings_active_uq
  ON carbon_source_mappings(tenant_id, source_system, source_kind, legacy_id)
  WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS carbon_projects (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  proponent_ref text NOT NULL,
  title text NOT NULL,
  project_type text NOT NULL CHECK (project_type IN ('COMPOST_AEROBIC','MAGGOT_BSF','BIOGAS','RECYCLING','TRANSPORT','BIOCHAR')),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SCREENING','PREPARATION','VALIDATION_PENDING','VALIDATED','REGISTERED','ACTIVE_MONITORING','CLOSED','HOLD','REJECTED')),
  country text NOT NULL DEFAULT 'ID',
  project_boundary jsonb NOT NULL DEFAULT '{}'::jsonb,
  start_date date,
  registry_system text,
  registry_reference text,
  eligibility_decision text CHECK (eligibility_decision IS NULL OR eligibility_decision IN ('GO','HOLD','NO_GO')),
  eligibility_reason text,
  eligibility_decided_by varchar(64),
  eligibility_decided_at timestamptz,
  created_by varchar(64) NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_projects_official_ref_uq
  ON carbon_projects(registry_system, registry_reference)
  WHERE registry_system IS NOT NULL AND registry_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS carbon_project_sites (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  facility_id uuid NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  monitoring_scope text NOT NULL DEFAULT 'ORGANIC_COMPOST',
  participant_status text NOT NULL DEFAULT 'PENDING' CHECK (participant_status IN ('PENDING','CONSENTED','SUSPENDED','WITHDRAWN')),
  consent_evidence_id uuid,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, project_id, facility_id, effective_from),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE TABLE IF NOT EXISTS carbon_project_versions (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  version_no integer NOT NULL CHECK (version_no > 0),
  methodology_version_id uuid,
  boundary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  monitoring_plan_id uuid,
  dram_summary text,
  doc_hash text CHECK (doc_hash IS NULL OR doc_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','LOCKED','SUPERSEDED')),
  effective_at timestamptz,
  created_by varchar(64) NOT NULL,
  submitted_by varchar(64),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, project_id, version_no),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_participants (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  legal_party text NOT NULL,
  participant_role text NOT NULL CHECK (participant_role IN ('OWNER','AGGREGATOR','OPERATOR','BUYER','COMMUNITY_REP','ENV_FUND')),
  external_org_ref text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REVOKED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_evidence (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  project_id uuid,
  facility_id uuid,
  object_key text NOT NULL,
  original_filename text NOT NULL,
  sha256 text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text NOT NULL,
  byte_count bigint NOT NULL DEFAULT 0 CHECK (byte_count >= 0),
  captured_at timestamptz,
  received_at timestamptz,
  uploaded_by varchar(64) NOT NULL,
  status text NOT NULL DEFAULT 'PENDING_UPLOAD' CHECK (status IN ('PENDING_UPLOAD','QUARANTINED','SCANNED','ACCEPTED','REJECTED','SUPERSEDED','EXPIRED')),
  scan_state text NOT NULL DEFAULT 'PENDING' CHECK (scan_state IN ('PENDING','CLEAN','QUARANTINED','ERROR')),
  retention_policy_version text NOT NULL DEFAULT '2026-v1',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, object_key)
);

CREATE TABLE IF NOT EXISTS carbon_evidence_links (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  evidence_id uuid NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('PROJECT','RIGHTS','METHOD_VERSION','BASELINE','SOURCE_LOT','OUTCOME_RECEIPT','OBSERVATION','MRV_REPORT','REVIEW','CORRECTIVE_ACTION','REGISTRY_RECORD','ISSUANCE','TRADE','SETTLEMENT','RETIREMENT','PAYOUT','CALIBRATION')),
  target_id text NOT NULL,
  purpose text NOT NULL,
  linked_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, evidence_id, target_type, target_id),
  FOREIGN KEY (tenant_id, evidence_id) REFERENCES carbon_evidence(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_rights (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  source_scope text NOT NULL,
  holder_party text NOT NULL,
  grantor_party text NOT NULL,
  rights_bps integer NOT NULL CHECK (rights_bps > 0 AND rights_bps <= 10000),
  claim_type text NOT NULL CHECK (claim_type IN ('CREDIT_OWNERSHIP','REPORTING_ONLY','AGGREGATION_MANDATE')),
  effective_from date NOT NULL,
  effective_to date NOT NULL,
  signed_evidence_id uuid,
  conflict_status text NOT NULL DEFAULT 'CLEAR' CHECK (conflict_status IN ('CLEAR','OVERLAP_FLAGGED','RESOLVED')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','EXPIRED','REVOKED')),
  submitted_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  CHECK (effective_to >= effective_from),
  CHECK (approved_by IS NULL OR approved_by <> submitted_by)
);

CREATE TABLE IF NOT EXISTS carbon_project_grants (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  actor_id varchar(64) NOT NULL,
  issued_by varchar(64) NOT NULL,
  project_id uuid,
  facility_id uuid,
  capability text NOT NULL CHECK (capability IN ('PROJECT_MANAGER','MRV_ANALYST','MRV_REVIEWER','VERIFIER','REGISTRY_OPERATOR','MARKET_RECONCILER','FINANCE_APPROVER','ESG_VIEWER')),
  organization_ref text,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by varchar(64),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK (actor_id <> issued_by)
);

CREATE INDEX IF NOT EXISTS carbon_project_grants_lookup_idx
  ON carbon_project_grants(tenant_id, actor_id, capability)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS carbon_source_lots (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('WEIGHING','BANK_DEPOSIT','BATCH_OUTPUT','RESIDUE','EXTERNAL_INTAKE')),
  source_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  physical_lot_key text NOT NULL,
  observed_at timestamptz NOT NULL,
  quantity_gram bigint NOT NULL CHECK (quantity_gram >= 0),
  waste_category text NOT NULL,
  quality_status text NOT NULL DEFAULT 'UNREVIEWED' CHECK (quality_status IN ('UNREVIEWED','CANDIDATE','NEEDS_EVIDENCE','APPROVED','EXCLUDED')),
  eligibility_status text NOT NULL DEFAULT 'NEEDS_EVIDENCE' CHECK (eligibility_status IN ('CANDIDATE','NEEDS_EVIDENCE','EXCLUDED','FROZEN')),
  is_frozen boolean NOT NULL DEFAULT false,
  snapshot_hash text NOT NULL CHECK (snapshot_hash ~ '^[0-9a-f]{64}$'),
  supersedes_lot_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, source_kind, source_id, revision),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE INDEX IF NOT EXISTS carbon_source_lots_physical_key_idx
  ON carbon_source_lots(tenant_id, physical_lot_key);

CREATE TABLE IF NOT EXISTS carbon_source_allocations (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  lot_id uuid NOT NULL,
  destination_activity_id text NOT NULL,
  destination_kind text NOT NULL CHECK (destination_kind IN ('COMPOST_BATCH','MAGGOT_BATCH','RESIDUE_TRANSFER','MATERIAL_SALE','PROJECT_PERIOD','EXCLUSION')),
  quantity_gram bigint NOT NULL CHECK (quantity_gram > 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','RELEASED','REVERSED')),
  effective_at timestamptz NOT NULL DEFAULT now(),
  scope text NOT NULL DEFAULT 'PRIMARY',
  notes text,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, lot_id) REFERENCES carbon_source_lots(tenant_id, id)
);

CREATE OR REPLACE FUNCTION carbon_guard_lot_overallocation() RETURNS trigger AS $$
DECLARE
  lot_qty bigint;
  active_sum bigint;
BEGIN
  IF NEW.status <> 'ACTIVE' THEN
    RETURN NEW;
  END IF;
  SELECT quantity_gram INTO lot_qty
    FROM carbon_source_lots
    WHERE tenant_id = NEW.tenant_id AND id = NEW.lot_id
    FOR UPDATE;
  IF lot_qty IS NULL THEN
    RAISE EXCEPTION 'Source lot not found for allocation' USING ERRCODE = '23503';
  END IF;
  SELECT COALESCE(SUM(quantity_gram), 0) INTO active_sum
    FROM carbon_source_allocations
    WHERE tenant_id = NEW.tenant_id
      AND lot_id = NEW.lot_id
      AND status = 'ACTIVE'
      AND id <> NEW.id;
  IF active_sum + NEW.quantity_gram > lot_qty THEN
    RAISE EXCEPTION 'Allocation exceeds available source lot quantity (available: %, requested: %)', lot_qty - active_sum, NEW.quantity_gram
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_carbon_guard_lot_overallocation ON carbon_source_allocations;
CREATE TRIGGER trg_carbon_guard_lot_overallocation
  BEFORE INSERT OR UPDATE ON carbon_source_allocations
  FOR EACH ROW EXECUTE FUNCTION carbon_guard_lot_overallocation();

CREATE TABLE IF NOT EXISTS carbon_process_events (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  activity_id text NOT NULL,
  process_kind text NOT NULL CHECK (process_kind IN ('COMPOST_AEROBIC','MAGGOT_BSF','SHREDDING','RESIDUE_BALING','BIOGAS','BIOCHAR','RESIDUE_TRANSFER')),
  started_at timestamptz,
  finished_at timestamptz,
  input_gram bigint NOT NULL CHECK (input_gram >= 0),
  output_gram bigint NOT NULL DEFAULT 0 CHECK (output_gram >= 0),
  residue_gram bigint NOT NULL DEFAULT 0 CHECK (residue_gram >= 0),
  processing_stage text NOT NULL,
  end_use text,
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_outcome_receipts (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  lot_id uuid,
  activity_id text NOT NULL,
  receiver_id text NOT NULL,
  receiver_name text NOT NULL,
  receipt_no text NOT NULL,
  end_treatment text NOT NULL CHECK (end_treatment IN ('COMPOST_SOIL_APPLICATION','COMPOST_SALE','RECYCLER_PROCESSED','TPA_LANDFILL_DISPOSAL','OTHER_VERIFIED')),
  received_gram bigint NOT NULL CHECK (received_gram > 0),
  received_at timestamptz NOT NULL,
  evidence_id uuid,
  verified_by varchar(64),
  verified_at timestamptz,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, receiver_id, receipt_no)
);

CREATE TABLE IF NOT EXISTS carbon_exclusions (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid,
  lot_id uuid,
  quantity_gram bigint NOT NULL CHECK (quantity_gram >= 0),
  reason_code text NOT NULL,
  reason_detail text NOT NULL,
  excluded_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'EXCLUDED' CHECK (status IN ('EXCLUDED','REVERSED')),
  decided_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_audit_events (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id bigserial PRIMARY KEY,
  project_id uuid,
  actor_id varchar(64) NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  entity_version integer,
  before_hash text,
  after_hash text,
  reason text,
  correlation_id text NOT NULL,
  prev_digest text,
  event_digest text NOT NULL CHECK (event_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS carbon_audit_events_tenant_idx
  ON carbon_audit_events(tenant_id, id DESC);

CREATE OR REPLACE FUNCTION carbon_prevent_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are forbidden', TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_carbon_audit_append_only ON carbon_audit_events;
CREATE TRIGGER trg_carbon_audit_append_only
  BEFORE UPDATE OR DELETE ON carbon_audit_events
  FOR EACH ROW EXECUTE FUNCTION carbon_prevent_mutation();

CREATE TABLE IF NOT EXISTS carbon_operational_outbox (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id bigserial PRIMARY KEY,
  source_type text NOT NULL,
  source_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  attempts integer NOT NULL DEFAULT 0,
  lease_until timestamptz,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSING','PROCESSED','DLQ')),
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (tenant_id, source_type, source_id, revision, event_type)
);

CREATE INDEX IF NOT EXISTS carbon_outbox_pending_idx
  ON carbon_operational_outbox(status, next_retry_at)
  WHERE status IN ('PENDING','PROCESSING');

CREATE TABLE IF NOT EXISTS carbon_integration_jobs (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  provider text NOT NULL,
  event_key text NOT NULL,
  job_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','RUNNING','COMPLETED','RETRY','DLQ')),
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  lease_until timestamptz,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  error_code text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, provider, event_key)
);

CREATE TABLE IF NOT EXISTS carbon_idempotency (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  actor_id varchar(64) NOT NULL,
  route_key text NOT NULL,
  request_key varchar(128) NOT NULL,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  response_status integer NOT NULL,
  response_body jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, actor_id, request_key)
);
