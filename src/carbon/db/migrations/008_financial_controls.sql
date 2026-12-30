-- 008_financial_controls.sql: Trade adjustments, partial listing fills, distribution runs & reversal evidence

CREATE TABLE IF NOT EXISTS carbon_trade_adjustments (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  trade_id uuid NOT NULL,
  amount_rp bigint NOT NULL,
  reason text NOT NULL,
  evidence_id uuid,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, trade_id) REFERENCES carbon_trades(tenant_id, id),
  FOREIGN KEY (tenant_id, evidence_id) REFERENCES carbon_evidence(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_listing_fills (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  listing_id uuid NOT NULL,
  trade_id uuid NOT NULL,
  filled_qty numeric(24,9) NOT NULL CHECK (filled_qty > 0),
  recorded_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, trade_id),
  FOREIGN KEY (tenant_id, listing_id) REFERENCES carbon_listings(tenant_id, id),
  FOREIGN KEY (tenant_id, trade_id) REFERENCES carbon_trades(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_distribution_runs (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  settlement_id uuid NOT NULL,
  rule_id uuid NOT NULL,
  distributable_rp bigint NOT NULL CHECK (distributable_rp >= 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVERSED')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, settlement_id) REFERENCES carbon_settlements(tenant_id, id),
  FOREIGN KEY (tenant_id, rule_id) REFERENCES carbon_benefit_rules(tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carbon_distribution_runs_active_settlement
  ON carbon_distribution_runs (tenant_id, settlement_id)
  WHERE status = 'ACTIVE';

ALTER TABLE carbon_listings
  ADD COLUMN IF NOT EXISTS filled_qty numeric(24,9) NOT NULL DEFAULT 0 CHECK (filled_qty >= 0);

ALTER TABLE carbon_benefit_allocations
  ADD COLUMN IF NOT EXISTS distribution_run_id uuid;

ALTER TABLE carbon_payouts
  ADD COLUMN IF NOT EXISTS reversal_evidence_id uuid;

DO $mig008$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_benefit_alloc_run') THEN
    ALTER TABLE carbon_benefit_allocations
      ADD CONSTRAINT fk_carbon_benefit_alloc_run
      FOREIGN KEY (tenant_id, distribution_run_id) REFERENCES carbon_distribution_runs(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_payouts_reversal_evidence') THEN
    ALTER TABLE carbon_payouts
      ADD CONSTRAINT fk_carbon_payouts_reversal_evidence
      FOREIGN KEY (tenant_id, reversal_evidence_id) REFERENCES carbon_evidence(tenant_id, id);
  END IF;
END $mig008$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_carbon_settlements_active_trade
  ON carbon_settlements (tenant_id, trade_id)
  WHERE status IN ('PENDING','CONFIRMED');

CREATE UNIQUE INDEX IF NOT EXISTS idx_carbon_payouts_payment_ref_paid
  ON carbon_payouts (tenant_id, payment_ref)
  WHERE payment_ref IS NOT NULL AND status = 'PAID';
