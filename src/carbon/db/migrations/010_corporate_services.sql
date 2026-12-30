-- 010_corporate_services.sql: Corporate waste service accounts, contracts, source shares, reports, disputes & payments

CREATE TABLE IF NOT EXISTS carbon_service_accounts (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  industry text,
  billing_email text,
  active boolean NOT NULL DEFAULT true,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS carbon_service_sites (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  service_account_id uuid NOT NULL,
  facility_id uuid NOT NULL,
  site_name text NOT NULL,
  address_summary text,
  active boolean NOT NULL DEFAULT true,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, service_account_id) REFERENCES carbon_service_accounts(tenant_id, id),
  FOREIGN KEY (tenant_id, facility_id) REFERENCES carbon_facilities(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_service_members (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  service_account_id uuid NOT NULL,
  actor_id varchar(64) NOT NULL,
  member_role text NOT NULL DEFAULT 'VIEWER' CHECK (member_role IN ('VIEWER','APPROVER','BILLING')),
  active boolean NOT NULL DEFAULT true,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, service_account_id, actor_id),
  FOREIGN KEY (tenant_id, service_account_id) REFERENCES carbon_service_accounts(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_service_contracts (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  service_account_id uuid NOT NULL,
  contract_code text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  rate_basis text NOT NULL CHECK (rate_basis IN ('PER_KG_RECEIVED','PER_KG_PROCESSED','PER_PICKUP','FIXED_FEE')),
  unit_rate_rp bigint NOT NULL CHECK (unit_rate_rp >= 0),
  waste_types jsonb NOT NULL DEFAULT '["ORGANIC"]'::jsonb,
  valid_from date NOT NULL,
  valid_to date,
  dispute_window_days integer NOT NULL DEFAULT 7 CHECK (dispute_window_days >= 0),
  carbon_rights_separated boolean NOT NULL DEFAULT true CHECK (carbon_rights_separated = true),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','SUPERSEDED','CLOSED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, contract_code, version),
  FOREIGN KEY (tenant_id, service_account_id) REFERENCES carbon_service_accounts(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_source_shares (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  source_lot_id uuid NOT NULL,
  service_account_id uuid NOT NULL,
  service_site_id uuid,
  quantity_gram bigint NOT NULL CHECK (quantity_gram > 0),
  attribution_method text NOT NULL DEFAULT 'DIRECT_TICKET',
  notes text,
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, source_lot_id, service_account_id),
  FOREIGN KEY (tenant_id, source_lot_id) REFERENCES carbon_source_lots(tenant_id, id),
  FOREIGN KEY (tenant_id, service_account_id) REFERENCES carbon_service_accounts(tenant_id, id),
  FOREIGN KEY (tenant_id, service_site_id) REFERENCES carbon_service_sites(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_service_reports (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  service_account_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  report_no text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ACCEPTED','DISPUTED','SUPERSEDED')),
  received_gram bigint NOT NULL DEFAULT 0 CHECK (received_gram >= 0),
  allocated_gram bigint NOT NULL DEFAULT 0 CHECK (allocated_gram >= 0),
  wip_gram bigint NOT NULL DEFAULT 0 CHECK (wip_gram >= 0),
  delivered_gram bigint NOT NULL DEFAULT 0 CHECK (delivered_gram >= 0),
  residue_gram bigint NOT NULL DEFAULT 0 CHECK (residue_gram >= 0),
  gap_gram bigint NOT NULL DEFAULT 0,
  subtotal_rp bigint NOT NULL DEFAULT 0 CHECK (subtotal_rp >= 0),
  disclosure_label text NOT NULL DEFAULT 'Laporan layanan pengolahan sampah',
  manifest_hash text CHECK (manifest_hash IS NULL OR manifest_hash ~ '^[0-9a-f]{64}$'),
  prepared_by varchar(64) NOT NULL,
  published_by varchar(64),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, report_no, version),
  FOREIGN KEY (tenant_id, service_account_id) REFERENCES carbon_service_accounts(tenant_id, id),
  FOREIGN KEY (tenant_id, contract_id) REFERENCES carbon_service_contracts(tenant_id, id),
  CHECK (published_by IS NULL OR published_by <> prepared_by)
);

CREATE TABLE IF NOT EXISTS carbon_service_lines (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  report_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  source_lot_id uuid,
  billable_key text NOT NULL,
  rate_basis text NOT NULL,
  quantity_gram bigint NOT NULL DEFAULT 0 CHECK (quantity_gram >= 0),
  unit_rate_rp bigint NOT NULL DEFAULT 0 CHECK (unit_rate_rp >= 0),
  amount_rp bigint NOT NULL DEFAULT 0 CHECK (amount_rp >= 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISPUTED','INVOICED','PAID')),
  description text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, contract_id, billable_key),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_service_reports(tenant_id, id),
  FOREIGN KEY (tenant_id, contract_id) REFERENCES carbon_service_contracts(tenant_id, id),
  FOREIGN KEY (tenant_id, source_lot_id) REFERENCES carbon_source_lots(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_service_disputes (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  report_id uuid NOT NULL,
  line_id uuid,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','REJECTED')),
  raised_by varchar(64) NOT NULL,
  resolved_by varchar(64),
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_service_reports(tenant_id, id),
  FOREIGN KEY (tenant_id, line_id) REFERENCES carbon_service_lines(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_service_payments (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  report_id uuid NOT NULL,
  reference_no text NOT NULL,
  amount_rp bigint NOT NULL CHECK (amount_rp > 0),
  paid_date date NOT NULL,
  evidence_id uuid,
  recorded_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, reference_no),
  FOREIGN KEY (tenant_id, report_id) REFERENCES carbon_service_reports(tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_id) REFERENCES carbon_evidence(tenant_id, id)
);
