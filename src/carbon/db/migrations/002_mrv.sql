-- SOCIET Carbon Migration 002: Methodologies, Factors, Baselines, Monitoring, Devices, QA, Calculations, MRV Reports & Reviews

CREATE TABLE IF NOT EXISTS carbon_methods (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  code text NOT NULL,
  title text NOT NULL,
  standard text NOT NULL,
  project_type text NOT NULL CHECK (project_type IN ('COMPOST_AEROBIC','MAGGOT_BSF','BIOGAS','RECYCLING','TRANSPORT','BIOCHAR')),
  status text NOT NULL DEFAULT 'CANDIDATE' CHECK (status IN ('CANDIDATE','ACCEPTED','DEPRECATED')),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS carbon_method_versions (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  method_id uuid NOT NULL,
  version_tag text NOT NULL,
  source_url text,
  file_hash text NOT NULL CHECK (file_hash ~ '^[0-9a-f]{64}$'),
  accepted_scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  acceptance_evidence_id uuid,
  ruleset_id text NOT NULL,
  valid_from date NOT NULL,
  valid_to date,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','REVIEWED','APPROVED','DEPRECATED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, method_id, version_tag),
  FOREIGN KEY (tenant_id, method_id) REFERENCES carbon_methods(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_factor_sets (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  name text NOT NULL,
  methodology_version_id uuid NOT NULL,
  region text NOT NULL DEFAULT 'ID',
  gwp_basis text NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','REVIEWED','APPROVED','DEPRECATED')),
  is_sandbox boolean NOT NULL DEFAULT false,
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, methodology_version_id) REFERENCES carbon_method_versions(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_factors (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  set_id uuid NOT NULL,
  parameter_code text NOT NULL,
  value_decimal numeric(24,9) NOT NULL,
  unit text NOT NULL,
  uncertainty_pct numeric(10,4),
  provenance text NOT NULL,
  reference_doc text NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, set_id, parameter_code),
  FOREIGN KEY (tenant_id, set_id) REFERENCES carbon_factor_sets(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_baselines (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  project_version_id uuid NOT NULL,
  scenario_code text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  model_inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_hash text NOT NULL CHECK (evidence_hash ~ '^[0-9a-f]{64}$'),
  additionality_conclusion text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','LOCKED','REJECTED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, project_version_id) REFERENCES carbon_project_versions(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_monitoring_plans (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  project_version_id uuid NOT NULL,
  parameter_code text NOT NULL,
  unit text NOT NULL,
  sampling_frequency text NOT NULL,
  measurement_kind text NOT NULL CHECK (measurement_kind IN ('SCALE','METER','INVOICE','SENSOR','LAB_SAMPLE','RECEIPT','TRIP_LOG')),
  mandatory boolean NOT NULL DEFAULT true,
  calibration_required boolean NOT NULL DEFAULT false,
  responsible_actor_id varchar(64),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, project_version_id, parameter_code),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, project_version_id) REFERENCES carbon_project_versions(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_devices (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  serial text NOT NULL,
  device_kind text NOT NULL CHECK (device_kind IN ('SCALE','ELECTRICITY_METER','TEMP_SENSOR','MOISTURE_SENSOR','GAS_METER','FUEL_METER')),
  allowed_units jsonb NOT NULL DEFAULT '[]'::jsonb,
  public_key_pem text,
  last_counter bigint NOT NULL DEFAULT 0,
  calibration_status text NOT NULL DEFAULT 'UNCALIBRATED' CHECK (calibration_status IN ('UNCALIBRATED','VALID','EXPIRED','REVOKED')),
  active boolean NOT NULL DEFAULT true,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, serial),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_calibration_records (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  device_id uuid NOT NULL,
  issuer text NOT NULL,
  certificate_ref text NOT NULL,
  certificate_evidence_id uuid,
  valid_from date NOT NULL,
  valid_to date NOT NULL,
  tolerance_pct numeric(10,4),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, device_id, certificate_ref),
  FOREIGN KEY (tenant_id, device_id) REFERENCES carbon_devices(tenant_id, id),
  CHECK (valid_to >= valid_from)
);

CREATE TABLE IF NOT EXISTS carbon_periods (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  project_version_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','QA_REVIEW','FROZEN','REPORT_SUBMITTED','VERIFIED','REOPEN_REQUESTED','SUPERSEDED')),
  freeze_hash text CHECK (freeze_hash IS NULL OR freeze_hash ~ '^[0-9a-f]{64}$'),
  frozen_by varchar(64),
  frozen_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, project_version_id) REFERENCES carbon_project_versions(tenant_id, id),
  CHECK (period_end >= period_start)
);

CREATE TABLE IF NOT EXISTS carbon_observations (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  facility_id uuid NOT NULL,
  source_lot_id uuid,
  device_id uuid,
  parameter_code text NOT NULL,
  observed_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  value_decimal numeric(24,9) NOT NULL,
  unit text NOT NULL,
  uncertainty_pct numeric(10,4),
  measurement_kind text NOT NULL,
  quality_status text NOT NULL DEFAULT 'UNREVIEWED' CHECK (quality_status IN ('UNREVIEWED','APPROVED','REJECTED','QUARANTINED')),
  status text NOT NULL DEFAULT 'PENDING_QA' CHECK (status IN ('PENDING_QA','ACCEPTED','REJECTED','SUPERSEDED')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  device_counter bigint,
  submitted_by varchar(64) NOT NULL,
  reviewed_by varchar(64),
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  CHECK (reviewed_by IS NULL OR reviewed_by <> submitted_by)
);

CREATE TABLE IF NOT EXISTS carbon_qa_findings (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  calc_run_id uuid,
  severity text NOT NULL CHECK (severity IN ('CRITICAL','MAJOR','MINOR','INFO')),
  rule_code text NOT NULL,
  source_ref text,
  message text NOT NULL,
  owner_id varchar(64),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','WAIVED')),
  resolved_by varchar(64),
  resolved_at timestamptz,
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_calc_runs (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  methodology_version_id uuid NOT NULL,
  baseline_id uuid,
  factor_set_id uuid NOT NULL,
  engine_version text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('SANDBOX','MRV_CANDIDATE')),
  input_hash text NOT NULL CHECK (input_hash ~ '^[0-9a-f]{64}$'),
  baseline_emissions numeric(24,9) NOT NULL DEFAULT 0,
  project_emissions numeric(24,9) NOT NULL DEFAULT 0,
  leakage_emissions numeric(24,9) NOT NULL DEFAULT 0,
  gross_reduction numeric(24,9) NOT NULL DEFAULT 0,
  deductions numeric(24,9) NOT NULL DEFAULT 0,
  net_reduction numeric(24,9) NOT NULL DEFAULT 0,
  candidate_credit_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (candidate_credit_qty >= 0),
  uncertainty_pct numeric(10,4),
  status text NOT NULL CHECK (status IN ('COMPLETED','BLOCKED','SUPERSEDED')),
  blocking_findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  excluded_lots jsonb NOT NULL DEFAULT '[]'::jsonb,
  supersedes_run_id uuid,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period_id, input_hash, mode),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, methodology_version_id) REFERENCES carbon_method_versions(tenant_id, id),
  FOREIGN KEY (tenant_id, factor_set_id) REFERENCES carbon_factor_sets(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_calc_lines (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  run_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('BE','PE','LE','DEDUCTION')),
  parameter_code text NOT NULL,
  expression text NOT NULL,
  resolved_inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  emission_value numeric(24,9) NOT NULL,
  unit text NOT NULL DEFAULT 'tCO2e',
  source_ref text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES carbon_calc_runs(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_mrv_reports (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  run_id uuid NOT NULL,
  version_no integer NOT NULL CHECK (version_no > 0),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','CORRECTION_REQUIRED','RESUBMITTED','VERIFIED','REJECTED','SUPERSEDED')),
  report_hash text NOT NULL CHECK (report_hash ~ '^[0-9a-f]{64}$'),
  manifest jsonb NOT NULL DEFAULT '{}'::jsonb,
  signed_evidence_id uuid,
  prepared_by varchar(64) NOT NULL,
  submitted_by varchar(64),
  submitted_at timestamptz,
  verified_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period_id, version_no),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES carbon_calc_runs(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_reviews (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  report_id uuid NOT NULL,
  verifier_actor_id varchar(64) NOT NULL,
  verifier_org_ref text NOT NULL,
  review_type text NOT NULL CHECK (review_type IN ('VALIDATION','VERIFICATION')),
  decision text NOT NULL CHECK (decision IN ('VERIFIED','CORRECTION_REQUIRED','REJECTED')),
  signed_ref text,
  signed_evidence_id uuid,
  summary text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_mrv_reports(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_corrective_actions (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  report_id uuid NOT NULL,
  review_id uuid,
  severity text NOT NULL CHECK (severity IN ('CRITICAL','MAJOR','MINOR')),
  description text NOT NULL,
  raised_by varchar(64) NOT NULL,
  owner_id varchar(64) NOT NULL,
  due_date date,
  resolution_text text,
  resolution_evidence_id uuid,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESPONDED','CLOSED','REJECTED')),
  closed_by varchar(64),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_mrv_reports(tenant_id, id)
);
