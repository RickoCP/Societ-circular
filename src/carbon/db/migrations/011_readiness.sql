-- 011_readiness.sql: Carbon readiness rules, scored runs & deduplicated operational tasks

CREATE TABLE IF NOT EXISTS carbon_readiness_rules (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  version_tag text NOT NULL,
  weights jsonb NOT NULL,
  thresholds jsonb NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, version_tag)
);

CREATE TABLE IF NOT EXISTS carbon_readiness_runs (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  facility_id uuid,
  period_id uuid,
  rule_version text NOT NULL,
  score numeric(6,2),
  band text NOT NULL CHECK (band IN ('READY_FOR_INTERNAL_REVIEW','NEEDS_IMPROVEMENT','NEEDS_ASSISTANCE','BLOCKED','NOT_ASSESSABLE')),
  blockers jsonb NOT NULL DEFAULT '[]'::jsonb,
  components jsonb NOT NULL DEFAULT '[]'::jsonb,
  reason text,
  computed_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_tasks (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  project_id uuid,
  facility_id uuid,
  target_type text NOT NULL,
  target_id text NOT NULL,
  rule_code text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  severity text NOT NULL DEFAULT 'MAJOR' CHECK (severity IN ('CRITICAL','MAJOR','MINOR','INFO')),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','DONE','DISMISSED')),
  owner_id varchar(64),
  due_date date,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by varchar(64) NOT NULL,
  resolved_by varchar(64),
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carbon_tasks_active_unique
  ON carbon_tasks (tenant_id, target_type, target_id, rule_code)
  WHERE status IN ('OPEN','IN_PROGRESS');
