-- 012_portfolio.sql: Cross-tenant portfolio invites, share consents & sanitized publications

CREATE TABLE IF NOT EXISTS carbon_portfolio_invites (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  portfolio_code text NOT NULL,
  organizer_tenant_id varchar(64) NOT NULL,
  member_tenant_id varchar(64) NOT NULL,
  allowed_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  valid_from date NOT NULL,
  valid_to date,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REJECTED','REVOKED')),
  invited_by varchar(64) NOT NULL,
  decided_by varchar(64),
  decision_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, portfolio_code, member_tenant_id, valid_from)
);

CREATE TABLE IF NOT EXISTS carbon_share_consents (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  scope_kind text NOT NULL CHECK (scope_kind IN ('PORTFOLIO','FINANCING','PARTNER')),
  recipient_ref text NOT NULL,
  purpose text NOT NULL,
  allowed_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  packet_version integer NOT NULL DEFAULT 1 CHECK (packet_version > 0),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_to timestamptz,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED','EXPIRED')),
  granted_by varchar(64) NOT NULL,
  revoked_by varchar(64),
  revoke_reason text,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_portfolio_publications (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  portfolio_code text NOT NULL,
  source_tenant_id varchar(64) NOT NULL,
  consent_id uuid,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  unique_waste_gram bigint NOT NULL DEFAULT 0 CHECK (unique_waste_gram >= 0),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED','SUPERSEDED')),
  published_by varchar(64) NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, consent_id) REFERENCES carbon_share_consents(tenant_id, id)
);
