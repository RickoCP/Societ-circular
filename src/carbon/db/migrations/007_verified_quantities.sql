-- 007_verified_quantities.sql: Verified quantities on reviews, issuance review link & serial ranges

ALTER TABLE carbon_reviews
  ADD COLUMN IF NOT EXISTS verified_quantity numeric(24,9) CHECK (verified_quantity IS NULL OR verified_quantity >= 0),
  ADD COLUMN IF NOT EXISTS verified_unit text NOT NULL DEFAULT 'tCO2e',
  ADD COLUMN IF NOT EXISTS grant_id uuid,
  ADD COLUMN IF NOT EXISTS report_version integer,
  ADD COLUMN IF NOT EXISTS period_id uuid,
  ADD COLUMN IF NOT EXISTS exception_reason text;

ALTER TABLE carbon_issuances
  ADD COLUMN IF NOT EXISTS review_id uuid;

ALTER TABLE carbon_unit_lots
  ADD COLUMN IF NOT EXISTS serial_range_start text,
  ADD COLUMN IF NOT EXISTS serial_range_end text;

DO $mig007$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_reviews_grant') THEN
    ALTER TABLE carbon_reviews
      ADD CONSTRAINT fk_carbon_reviews_grant
      FOREIGN KEY (tenant_id, grant_id) REFERENCES carbon_project_grants(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_reviews_period') THEN
    ALTER TABLE carbon_reviews
      ADD CONSTRAINT fk_carbon_reviews_period
      FOREIGN KEY (tenant_id, period_id) REFERENCES carbon_periods(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_carbon_issuances_review') THEN
    ALTER TABLE carbon_issuances
      ADD CONSTRAINT fk_carbon_issuances_review
      FOREIGN KEY (tenant_id, review_id) REFERENCES carbon_reviews(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_carbon_reviews_validation_no_qty') THEN
    ALTER TABLE carbon_reviews
      ADD CONSTRAINT chk_carbon_reviews_validation_no_qty
      CHECK (review_type <> 'VALIDATION' OR verified_quantity IS NULL);
  END IF;
END $mig007$;

CREATE INDEX IF NOT EXISTS idx_carbon_issuances_review_active
  ON carbon_issuances (tenant_id, review_id, status)
  WHERE status IN ('PENDING_REGISTRY','CONFIRMED','REQUESTED');

CREATE INDEX IF NOT EXISTS idx_carbon_unit_lots_serial_range
  ON carbon_unit_lots (registry_system, serial_range_start, serial_range_end)
  WHERE serial_range_start IS NOT NULL AND serial_range_end IS NOT NULL;
