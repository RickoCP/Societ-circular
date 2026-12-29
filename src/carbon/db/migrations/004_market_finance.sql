-- SOCIET Carbon Migration 004: Market Operations (manual-first), Settlements, Benefit Sharing, Payouts & Finance Posting Bridge

CREATE TABLE IF NOT EXISTS carbon_listings (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  unit_lot_id uuid NOT NULL,
  qty numeric(24,9) NOT NULL CHECK (qty > 0),
  channel text NOT NULL,
  provider_listing_ref text,
  state text NOT NULL DEFAULT 'REQUESTED' CHECK (state IN ('DRAFT','REQUESTED','LISTED','PARTIALLY_FILLED','FILLED','EXPIRED','CANCELLED','FAILED')),
  evidence_id uuid,
  submitted_by varchar(64) NOT NULL,
  approved_by varchar(64),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, unit_lot_id) REFERENCES carbon_unit_lots(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> submitted_by)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_listings_provider_ref_uq
  ON carbon_listings(channel, provider_listing_ref)
  WHERE provider_listing_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS carbon_trades (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  listing_id uuid,
  unit_lot_id uuid,
  provider text NOT NULL,
  external_trade_id text NOT NULL,
  buyer_party text NOT NULL,
  seller_party text NOT NULL,
  qty numeric(24,9) NOT NULL CHECK (qty > 0),
  agreed_price_rp bigint NOT NULL CHECK (agreed_price_rp >= 0),
  gross_rp bigint NOT NULL CHECK (gross_rp >= 0),
  trade_date date NOT NULL,
  status text NOT NULL DEFAULT 'REPORTED' CHECK (status IN ('REPORTED','MATCHED_EVIDENCE','SETTLEMENT_PENDING','SETTLED','DISPUTED','CANCELLED')),
  evidence_id uuid,
  statement_hash text CHECK (statement_hash IS NULL OR statement_hash ~ '^[0-9a-f]{64}$'),
  imported_by varchar(64) NOT NULL,
  reconciled_by varchar(64),
  reconciled_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, listing_id) REFERENCES carbon_listings(tenant_id, id),
  FOREIGN KEY (tenant_id, unit_lot_id) REFERENCES carbon_unit_lots(tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_trade_external_uq
  ON carbon_trades(provider, external_trade_id);

CREATE TABLE IF NOT EXISTS carbon_settlements (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  trade_id uuid NOT NULL,
  gross_rp bigint NOT NULL CHECK (gross_rp >= 0),
  fee_rp bigint NOT NULL DEFAULT 0 CHECK (fee_rp >= 0),
  tax_rp bigint NOT NULL DEFAULT 0 CHECK (tax_rp >= 0),
  net_rp bigint NOT NULL CHECK (net_rp >= 0),
  statement_ref text NOT NULL,
  bank_proof_evidence_id uuid,
  unit_transfer_ref text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONFIRMED','DISPUTED','REVERSED')),
  submitted_by varchar(64) NOT NULL,
  confirmed_by varchar(64),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, statement_ref),
  FOREIGN KEY (tenant_id, trade_id) REFERENCES carbon_trades(tenant_id, id),
  CHECK (net_rp = gross_rp - fee_rp - tax_rp),
  CHECK (confirmed_by IS NULL OR confirmed_by <> submitted_by)
);

CREATE TABLE IF NOT EXISTS carbon_benefit_rules (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  agreement_version text NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  splits_json jsonb NOT NULL,
  total_bps integer NOT NULL CHECK (total_bps = 10000),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','SUPERSEDED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, project_id, agreement_version),
  FOREIGN KEY (tenant_id, project_id) REFERENCES carbon_projects(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_benefit_allocations (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  settlement_id uuid NOT NULL,
  rule_id uuid NOT NULL,
  party_id text NOT NULL,
  party_name text NOT NULL,
  basis_points integer NOT NULL CHECK (basis_points >= 0 AND basis_points <= 10000),
  amount_rp bigint NOT NULL CHECK (amount_rp >= 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','PAID','REVERSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, settlement_id, rule_id, party_id),
  FOREIGN KEY (tenant_id, settlement_id) REFERENCES carbon_settlements(tenant_id, id),
  FOREIGN KEY (tenant_id, rule_id) REFERENCES carbon_benefit_rules(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_payouts (
  tenant_id varchar(64) NOT NULL,
  id uuid NOT NULL,
  allocation_id uuid NOT NULL,
  beneficiary text NOT NULL,
  amount_rp bigint NOT NULL CHECK (amount_rp > 0),
  payment_ref text,
  evidence_id uuid,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','PAYMENT_PENDING','PAID','FAILED','REVERSED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  confirmed_by varchar(64),
  confirmed_at timestamptz,
  failure_reason text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, allocation_id) REFERENCES carbon_benefit_allocations(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE UNIQUE INDEX IF NOT EXISTS carbon_payouts_payment_ref_uq
  ON carbon_payouts(tenant_id, payment_ref)
  WHERE payment_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS carbon_finance_postings (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  source_type text NOT NULL,
  source_id text NOT NULL,
  accounting_event text NOT NULL,
  category text NOT NULL CHECK (category IN ('CARBON_SALE_RECEIPT','CARBON_PROJECT_COST','CARBON_VERIFICATION_COST','CARBON_EXCHANGE_FEE','CARBON_BENEFIT_PAYOUT','CARBON_REFUND_REVERSAL')),
  direction text NOT NULL CHECK (direction IN ('INCOME','EXPENSE')),
  amount_rp bigint NOT NULL CHECK (amount_rp > 0),
  cashflow_ref text,
  reversal_ref text,
  posted_by varchar(64) NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, source_type, source_id, accounting_event)
);
