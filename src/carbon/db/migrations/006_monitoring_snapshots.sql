-- 006_monitoring_snapshots.sql: Measurement obligations, QA runs, locked period snapshots & reopen requests

CREATE TABLE IF NOT EXISTS carbon_measurement_obligations (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  facility_id uuid NOT NULL,
  parameter_code text NOT NULL,
  occurrence_key text NOT NULL,
  due_at timestamptz NOT NULL,
  evidence_required boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','FULFILLED','NO_OPERATION','EXCUSED','OVERDUE')),
  fulfilled_observation_id uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period_id, plan_id, facility_id, occurrence_key),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, plan_id) REFERENCES carbon_monitoring_plans(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  FOREIGN KEY (tenant_id, fulfilled_observation_id) REFERENCES carbon_observations(tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_carbon_obligations_period
  ON carbon_measurement_obligations (tenant_id, period_id, status);

CREATE TABLE IF NOT EXISTS carbon_qa_runs (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  run_number integer NOT NULL CHECK (run_number > 0),
  obligations_due integer NOT NULL DEFAULT 0 CHECK (obligations_due >= 0),
  obligations_fulfilled integer NOT NULL DEFAULT 0 CHECK (obligations_fulfilled >= 0),
  coverage_ratio numeric(10,6),
  coverage_status text NOT NULL CHECK (coverage_status IN ('COMPLETE','INCOMPLETE','NOT_ASSESSABLE')),
  can_freeze boolean NOT NULL DEFAULT false,
  blocking_count integer NOT NULL DEFAULT 0 CHECK (blocking_count >= 0),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  executed_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period_id, run_number),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_period_snapshots (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  snapshot_version integer NOT NULL CHECK (snapshot_version > 0),
  qa_run_id uuid NOT NULL,
  engine_version text NOT NULL,
  manifest jsonb NOT NULL,
  manifest_hash text NOT NULL CHECK (manifest_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'LOCKED' CHECK (status IN ('LOCKED','SUPERSEDED')),
  frozen_by varchar(64) NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period_id, snapshot_version),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  FOREIGN KEY (tenant_id, qa_run_id) REFERENCES carbon_qa_runs(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_period_reopen_requests (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  period_id uuid NOT NULL,
  reason text NOT NULL,
  impact_summary text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  requested_by varchar(64) NOT NULL,
  decided_by varchar(64),
  decision_notes text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id),
  CHECK (decided_by IS NULL OR decided_by <> requested_by)
);

ALTER TABLE carbon_qa_findings
  ADD COLUMN IF NOT EXISTS qa_run_id uuid;

ALTER TABLE carbon_observations
  ADD COLUMN IF NOT EXISTS obligation_id uuid;

ALTER TABLE carbon_calc_runs
  ADD COLUMN IF NOT EXISTS snapshot_id uuid;

DO $mig006$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_qa_findings_run') THEN
    ALTER TABLE carbon_qa_findings
      ADD CONSTRAINT fk_carbon_qa_findings_run
      FOREIGN KEY (tenant_id, qa_run_id) REFERENCES carbon_qa_runs(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_observations_obligation') THEN
    ALTER TABLE carbon_observations
      ADD CONSTRAINT fk_carbon_observations_obligation
      FOREIGN KEY (tenant_id, obligation_id) REFERENCES carbon_measurement_obligations(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_calc_runs_snapshot') THEN
    ALTER TABLE carbon_calc_runs
      ADD CONSTRAINT fk_carbon_calc_runs_snapshot
      FOREIGN KEY (tenant_id, snapshot_id) REFERENCES carbon_period_snapshots(tenant_id, id);
  END IF;
END $mig006$;
