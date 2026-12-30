-- 014_partner_packets.sql: Green financing cases, consented packets, deliveries & partner receipts

CREATE TABLE IF NOT EXISTS carbon_financing_cases (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  facility_id uuid NOT NULL,
  title text NOT NULL,
  purpose text NOT NULL,
  asset_kind text NOT NULL,
  requested_amount_rp bigint NOT NULL CHECK (requested_amount_rp > 0),
  vendor_quote_ref text,
  partner_code text NOT NULL CHECK (partner_code IN ('DESADANA','ADAMODAL','OTHER_MANUAL')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','CLOSED')),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_financing_packets (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  case_id uuid NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  partner_code text NOT NULL,
  consent_id uuid,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','CONSENTED','READY','SENT','ACKNOWLEDGED','FAILED','EXPIRED','REVOKED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, case_id, version),
  FOREIGN KEY (tenant_id, case_id) REFERENCES carbon_financing_cases(tenant_id, id),
  FOREIGN KEY (tenant_id, consent_id) REFERENCES carbon_share_consents(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_partner_deliveries (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  packet_id uuid NOT NULL,
  partner_code text NOT NULL,
  message_ref text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('manual','authorized')),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','SENT','ACKNOWLEDGED','FAILED','CANCELLED','PROVIDER_NOT_CONFIGURED')),
  error_code text,
  error_message text,
  attempted_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, partner_code, message_ref),
  FOREIGN KEY (tenant_id, packet_id) REFERENCES carbon_financing_packets(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_partner_receipts (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  delivery_id uuid NOT NULL,
  external_receipt_ref text NOT NULL,
  received_status text NOT NULL,
  evidence_id uuid,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, delivery_id, external_receipt_ref),
  FOREIGN KEY (tenant_id, delivery_id) REFERENCES carbon_partner_deliveries(tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_id) REFERENCES carbon_evidence(tenant_id, id)
);
