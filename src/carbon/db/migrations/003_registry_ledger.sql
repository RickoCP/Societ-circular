-- SOCIET Carbon Migration 003: Aggregation, SRUK Manual-First Registry, Official Issuances, Append-Only Unit Ledger, Retirements & Claims

CREATE TABLE IF NOT EXISTS carbon_aggregation_groups (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  name text NOT NULL,
  lead_proponent text NOT NULL,
  terms_summary text NOT NULL,
  eligibility_scope text NOT NULL,
  grouping_approval_status text NOT NULL DEFAULT 'PENDING' CHECK (grouping_approval_status IN ('PENDING','APPROVED','REJECTED','SUSPENDED')),
  methodology_version_id uuid,
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_aggregation_members (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  group_id uuid NOT NULL,
  project_id uuid NOT NULL,
  facility_id uuid NOT NULL,
  consent_evidence_id uuid,
  snapshot_hash text CHECK (snapshot_hash IS NULL OR snapshot_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','WITHDRAWN')),
  effective_from date NOT NULL,
  effective_to date,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, group_id, project_id, facility_id),
  FOREIGN KEY (tenant_id, group_id) REFERENCES carbon_aggregation_groups(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_registry_records (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  registry_system text NOT NULL,
  official_project_ref text NOT NULL,
  lifecycle_status text NOT NULL DEFAULT 'AWAITING_OFFICIAL_CONFIRMATION' CHECK (lifecycle_status IN ('AWAITING_OFFICIAL_CONFIRMATION','SUBMITTED','REGISTERED','DISPUTED','REVOKED','REJECTED')),
  evidence_id uuid,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  submitted_by varchar(64) NOT NULL,
  reviewer_id varchar(64),
  confirmed_at timestamptz,
  notes text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (registry_system, official_project_ref),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  CHECK (reviewer_id IS NULL OR reviewer_id <> submitted_by)
);

CREATE TABLE IF NOT EXISTS carbon_issuances (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  registry_record_id uuid NOT NULL,
  registry_system text NOT NULL,
  report_id uuid NOT NULL,
  issuing_authority text NOT NULL,
  certificate_ref text NOT NULL,
  vintage integer NOT NULL CHECK (vintage BETWEEN 2000 AND 2100),
  issue_date date NOT NULL,
  eligible_quantity numeric(24,9) NOT NULL CHECK (eligible_quantity > 0),
  restrictions text,
  official_evidence_id uuid,
  status text NOT NULL DEFAULT 'PENDING_REGISTRY' CHECK (status IN ('REQUESTED','PENDING_REGISTRY','CONFIRMED','REJECTED','DISPUTED','REVOKED')),
  submitted_by varchar(64) NOT NULL,
  confirmed_by varchar(64),
  confirmed_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, registry_record_id) REFERENCES carbon_registry_records(tenant_id, id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_mrv_reports(tenant_id, id),
  CHECK (confirmed_by IS NULL OR confirmed_by <> submitted_by)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_official_issuance_uq
  ON carbon_issuances(registry_system, certificate_ref);

CREATE TABLE IF NOT EXISTS carbon_unit_lots (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  issuance_id uuid NOT NULL,
  registry_system text NOT NULL,
  official_serial_key text NOT NULL,
  vintage integer NOT NULL CHECK (vintage BETWEEN 2000 AND 2100),
  account_ref text NOT NULL,
  original_qty numeric(24,9) NOT NULL CHECK (original_qty > 0),
  available_qty numeric(24,9) NOT NULL CHECK (available_qty >= 0),
  reserved_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  transferred_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (transferred_qty >= 0),
  retired_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (retired_qty >= 0),
  revoked_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (revoked_qty >= 0),
  status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','RESERVED','DEPLETED','FROZEN','DISPUTED','REVOKED')),
  restrictions text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, issuance_id) REFERENCES carbon_issuances(tenant_id, id),
  CHECK (original_qty = available_qty + reserved_qty + transferred_qty + retired_qty + revoked_qty)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_unit_lot_serial_global_uq
  ON carbon_unit_lots(registry_system, official_serial_key);

CREATE TABLE IF NOT EXISTS carbon_unit_events (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  lot_id uuid NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('ISSUE_IN','RESERVE','RELEASE_RESERVE','TRANSFER_OUT_FROM_RESERVE','TRANSFER_OUT','RETIRE','REVOKE','FREEZE','UNFREEZE')),
  qty numeric(24,9) NOT NULL CHECK (qty >= 0),
  from_account text,
  to_account text,
  external_ref text,
  event_time timestamptz NOT NULL DEFAULT now(),
  posted_by varchar(64) NOT NULL,
  reversal_ref text,
  idempotency_key text NOT NULL,
  notes text,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, lot_id) REFERENCES carbon_unit_lots(tenant_id, id)
);

DROP TRIGGER IF EXISTS trg_carbon_unit_events_append_only ON carbon_unit_events;
CREATE TRIGGER trg_carbon_unit_events_append_only
  BEFORE UPDATE OR DELETE ON carbon_unit_events
  FOR EACH ROW EXECUTE FUNCTION carbon_prevent_mutation();

CREATE TABLE IF NOT EXISTS carbon_retirements (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  lot_id uuid NOT NULL,
  qty numeric(24,9) NOT NULL CHECK (qty > 0),
  beneficiary text NOT NULL,
  purpose text NOT NULL,
  retirement_ref text NOT NULL,
  official_evidence_id uuid,
  retired_date date,
  status text NOT NULL DEFAULT 'PENDING_CONFIRMATION' CHECK (status IN ('PENDING_CONFIRMATION','CONFIRMED','REJECTED','CANCELLED')),
  submitted_by varchar(64) NOT NULL,
  confirmed_by varchar(64),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (retirement_ref),
  FOREIGN KEY (tenant_id, lot_id) REFERENCES carbon_unit_lots(tenant_id, id),
  CHECK (confirmed_by IS NULL OR confirmed_by <> submitted_by)
);

CREATE TABLE IF NOT EXISTS carbon_claims (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  lot_id uuid,
  retirement_id uuid,
  claim_type text NOT NULL CHECK (claim_type IN ('RETIRED_OFFSET','REPORTING_ONLY','AVOIDED_EMISSIONS_DISCLOSURE')),
  beneficiary text NOT NULL,
  buyer_actor_id varchar(64),
  scope_description text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  claim_copy text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REVOKED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_claims_unique_retired_offset_uq
  ON carbon_claims(retirement_id)
  WHERE claim_type = 'RETIRED_OFFSET' AND retirement_id IS NOT NULL AND status <> 'REVOKED';
