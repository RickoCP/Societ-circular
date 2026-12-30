-- 009_service_passports.sql: Waste Digital Passport, QR tokens, process balance & receipt review

CREATE TABLE IF NOT EXISTS carbon_passports (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  passport_code text NOT NULL,
  object_kind text NOT NULL CHECK (object_kind IN ('WEIGHING','BATCH','RESIDUE')),
  object_ref text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','UNDER_REVIEW','APPROVED','SUPERSEDED')),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by varchar(64) NOT NULL,
  reviewed_by varchar(64),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, passport_code),
  UNIQUE (tenant_id, object_kind, object_ref, version),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id),
  CHECK (reviewed_by IS NULL OR reviewed_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_passport_events (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  passport_id uuid NOT NULL,
  event_key text NOT NULL,
  event_kind text NOT NULL,
  quantity_gram bigint,
  occurred_at timestamptz NOT NULL,
  actor_id varchar(64) NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, passport_id, event_key),
  FOREIGN KEY (tenant_id, passport_id) REFERENCES carbon_passports(tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_id) REFERENCES carbon_evidence(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_passport_tokens (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  passport_id uuid NOT NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  scope text NOT NULL CHECK (scope IN ('INTERNAL','CUSTOMER')),
  service_account_id uuid,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_by varchar(64),
  revoke_reason text,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (token_hash),
  FOREIGN KEY (tenant_id, passport_id) REFERENCES carbon_passports(tenant_id, id)
);

ALTER TABLE carbon_process_events
  ADD COLUMN IF NOT EXISTS opening_wip_gram bigint NOT NULL DEFAULT 0 CHECK (opening_wip_gram >= 0),
  ADD COLUMN IF NOT EXISTS additive_gram bigint NOT NULL DEFAULT 0 CHECK (additive_gram >= 0),
  ADD COLUMN IF NOT EXISTS closing_wip_gram bigint NOT NULL DEFAULT 0 CHECK (closing_wip_gram >= 0),
  ADD COLUMN IF NOT EXISTS explained_loss_gram bigint NOT NULL DEFAULT 0 CHECK (explained_loss_gram >= 0),
  ADD COLUMN IF NOT EXISTS unexplained_gap_gram bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loss_explanation text,
  ADD COLUMN IF NOT EXISTS evidence_id uuid;

ALTER TABLE carbon_outcome_receipts
  ADD COLUMN IF NOT EXISTS delivery_ref text,
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'PENDING'
    CHECK (review_status IN ('PENDING','APPROVED','REJECTED')),
  ADD COLUMN IF NOT EXISTS reviewed_by varchar(64),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_notes text;
