-- 013_sponsored_rewards.sql: Sponsored reward budgets, idempotent awards & cross-app partner exchanges

CREATE TABLE IF NOT EXISTS carbon_reward_programs (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  sponsor_name text NOT NULL,
  budget_evidence_id uuid,
  max_points integer NOT NULL CHECK (max_points > 0),
  used_points integer NOT NULL DEFAULT 0 CHECK (used_points >= 0 AND used_points <= max_points),
  bonus_points_per_activity integer NOT NULL CHECK (bonus_points_per_activity > 0),
  daily_limit_per_household integer NOT NULL DEFAULT 1 CHECK (daily_limit_per_household > 0),
  allow_stack_with_regular boolean NOT NULL DEFAULT false,
  eligible_activity text NOT NULL DEFAULT 'ORGANIC_PICKUP',
  valid_from date NOT NULL,
  valid_to date,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','PAUSED','CLOSED')),
  created_by varchar(64) NOT NULL,
  approved_by varchar(64),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, budget_evidence_id) REFERENCES carbon_evidence(tenant_id, id),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE IF NOT EXISTS carbon_reward_awards (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  program_id uuid NOT NULL,
  source_activity_id text NOT NULL,
  household_id text NOT NULL,
  benefit_kind text NOT NULL DEFAULT 'SPONSOR_BONUS',
  award_day date NOT NULL,
  points_awarded integer NOT NULL CHECK (points_awarded > 0),
  circular_point_tx_id text,
  status text NOT NULL DEFAULT 'AWARDED' CHECK (status IN ('AWARDED','REVIEW_REQUIRED','REVERSED')),
  created_by varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, program_id, source_activity_id, household_id, benefit_kind),
  FOREIGN KEY (tenant_id, program_id) REFERENCES carbon_reward_programs(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS carbon_reward_exchanges (
  tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),
  id uuid NOT NULL,
  redemption_id text NOT NULL,
  partner_code text NOT NULL,
  external_ref text NOT NULL,
  household_id text NOT NULL,
  points_spent integer NOT NULL CHECK (points_spent > 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONFIRMED','UNCERTAIN','CANCELLED','FAILED')),
  error_code text,
  reconciled_by varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, partner_code, external_ref)
);
