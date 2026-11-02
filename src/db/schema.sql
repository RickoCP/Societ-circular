-- TPS3R Management System — Database Schema DDL (PostgreSQL & SQLite Compatible)
-- Multi-Tenant Ready with strict Foreign Keys, Check Constraints, and Indexes

-- 1. Master Tenant & Organization
CREATE TABLE IF NOT EXISTS tenants (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64) UNIQUE NOT NULL,
    tier VARCHAR(64) DEFAULT 'COMMUNITY',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS organizations (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(64) DEFAULT 'KSM_DESA',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tps3r_facilities (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64) UNIQUE NOT NULL,
    capacity_kg_day NUMERIC(10, 2) NOT NULL DEFAULT 5000.0,
    lat NUMERIC(10, 7) NOT NULL,
    lng NUMERIC(10, 7) NOT NULL
);

-- 2. Master Wilayah & Household
CREATE TABLE IF NOT EXISTS villages (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    district VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS rws (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    village_id VARCHAR(64) NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
    rw_number VARCHAR(16) NOT NULL,
    leader_name VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS rts (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    rw_id VARCHAR(64) NOT NULL REFERENCES rws(id) ON DELETE CASCADE,
    rt_number VARCHAR(16) NOT NULL,
    leader_name VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS households (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    rt_id VARCHAR(64) NOT NULL REFERENCES rts(id) ON DELETE CASCADE,
    code VARCHAR(64) UNIQUE NOT NULL,
    head_name VARCHAR(255) NOT NULL,
    phone VARCHAR(64),
    members_count INT DEFAULT 4,
    address TEXT NOT NULL,
    zone VARCHAR(128) NOT NULL,
    lat NUMERIC(10, 7) NOT NULL,
    lng NUMERIC(10, 7) NOT NULL,
    type VARCHAR(32) DEFAULT 'HOUSEHOLD' CHECK (type IN ('HOUSEHOLD', 'BUSINESS')),
    business_name VARCHAR(255),
    subscription_plan VARCHAR(64) DEFAULT 'RESIDENTIAL',
    waste_score INT DEFAULT 85 CHECK (waste_score BETWEEN 0 AND 100),
    tier VARCHAR(32) DEFAULT 'SILVER',
    active BOOLEAN DEFAULT TRUE,
    bank_balance NUMERIC(14, 2) DEFAULT 0.0 CHECK (bank_balance >= 0.0),
    green_points INT DEFAULT 0 CHECK (green_points >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Armada & Petugas
CREATE TABLE IF NOT EXISTS vehicles (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tps_id VARCHAR(64) NOT NULL REFERENCES tps3r_facilities(id) ON DELETE CASCADE,
    plate_number VARCHAR(32) UNIQUE NOT NULL,
    name VARCHAR(128) NOT NULL,
    type VARCHAR(64) NOT NULL,
    capacity_kg NUMERIC(10, 2) NOT NULL CHECK (capacity_kg > 0),
    current_load_kg NUMERIC(10, 2) DEFAULT 0.0 CHECK (current_load_kg >= 0),
    status VARCHAR(32) DEFAULT 'AVAILABLE',
    driver_name VARCHAR(255),
    fuel_percent INT DEFAULT 100 CHECK (fuel_percent BETWEEN 0 AND 100),
    odometer_km INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collectors (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(64) NOT NULL,
    vehicle_id VARCHAR(64) REFERENCES vehicles(id) ON DELETE SET NULL,
    rating NUMERIC(3, 2) DEFAULT 5.0,
    active BOOLEAN DEFAULT TRUE,
    attendance_status VARCHAR(32) DEFAULT 'PRESENT'
);

-- 4. Pickup Requests & Lifecycle
CREATE TABLE IF NOT EXISTS pickup_requests (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    household_id VARCHAR(64) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    waste_type VARCHAR(32) NOT NULL CHECK (waste_type IN ('ORGANIC', 'RECYCLABLE', 'RESIDUE', 'B3_SPECIAL')),
    bag_count INT NOT NULL DEFAULT 1 CHECK (bag_count > 0),
    est_volume_liters NUMERIC(8, 2) DEFAULT 10.0 CHECK (est_volume_liters > 0),
    status VARCHAR(32) NOT NULL DEFAULT 'REPORTED',
    notes TEXT,
    reported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sla_deadline TIMESTAMP NOT NULL,
    collected_at TIMESTAMP,
    assigned_collector_id VARCHAR(64) REFERENCES collectors(id),
    assigned_vehicle_id VARCHAR(64) REFERENCES vehicles(id),
    sorting_rating VARCHAR(32),
    failed_reason VARCHAR(64),
    failed_notes TEXT
);

-- 5. Waste Bank & Material
CREATE TABLE IF NOT EXISTS waste_materials (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL,
    unit VARCHAR(32) DEFAULT 'kg',
    grade VARCHAR(32) DEFAULT 'A',
    purchase_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (purchase_price_per_kg >= 0),
    selling_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (selling_price_per_kg >= purchase_price_per_kg),
    stock_kg NUMERIC(10, 2) NOT NULL DEFAULT 0.0 CHECK (stock_kg >= 0.0),
    effective_date DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS waste_bank_transactions (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    household_id VARCHAR(64) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    material_id VARCHAR(64) NOT NULL,
    gross_weight_kg NUMERIC(10, 2) NOT NULL CHECK (gross_weight_kg >= 0.0),
    deduction_kg NUMERIC(10, 2) NOT NULL DEFAULT 0.0 CHECK (deduction_kg >= 0.0),
    net_weight_kg NUMERIC(10, 2) NOT NULL CHECK (net_weight_kg >= 0.0),
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0.0),
    amount_rp NUMERIC(12, 2) NOT NULL,
    type VARCHAR(32) NOT NULL CHECK (type IN ('DEPOSIT', 'WITHDRAWAL')),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    operator_name VARCHAR(255) NOT NULL,
    idempotency_key VARCHAR(128) UNIQUE
);

-- 6. Green Point Accounts & Rewards
CREATE TABLE IF NOT EXISTS green_point_transactions (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    household_id VARCHAR(64) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    points_change INT NOT NULL,
    balance_after INT NOT NULL CHECK (balance_after >= 0),
    reason TEXT NOT NULL,
    related_request_id VARCHAR(64) REFERENCES pickup_requests(id) ON DELETE SET NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. TPS Weighing & Processing
CREATE TABLE IF NOT EXISTS weighing_records (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_plate VARCHAR(32) NOT NULL,
    collector_name VARCHAR(255) NOT NULL,
    route_zone VARCHAR(128) NOT NULL,
    waste_type VARCHAR(32) NOT NULL,
    gross_kg NUMERIC(10, 2) NOT NULL CHECK (gross_kg >= 0),
    tare_kg NUMERIC(10, 2) NOT NULL CHECK (tare_kg >= 0),
    net_kg NUMERIC(10, 2) NOT NULL CHECK (net_kg >= 0),
    weighed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    operator_name VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS processing_batches (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(64) UNIQUE NOT NULL,
    method VARCHAR(64) NOT NULL,
    input_kg NUMERIC(10, 2) NOT NULL CHECK (input_kg > 0),
    output_kg NUMERIC(10, 2) DEFAULT 0.0 CHECK (output_kg >= 0),
    residue_kg NUMERIC(10, 2) DEFAULT 0.0 CHECK (residue_kg >= 0),
    start_date DATE NOT NULL,
    estimated_finish_date DATE NOT NULL,
    status VARCHAR(32) DEFAULT 'IN_PROCESS',
    notes TEXT
);

-- 8. Off-taker Sales
CREATE TABLE IF NOT EXISTS material_sales (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    offtaker_id VARCHAR(64) NOT NULL,
    material_id VARCHAR(64) NOT NULL,
    weight_kg NUMERIC(10, 2) NOT NULL CHECK (weight_kg > 0),
    sale_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (sale_price_per_kg > 0),
    total_sale_rp NUMERIC(12, 2) NOT NULL CHECK (total_sale_rp > 0),
    cogs_rp NUMERIC(12, 2) NOT NULL CHECK (cogs_rp >= 0),
    margin_rp NUMERIC(12, 2) NOT NULL,
    transaction_date DATE NOT NULL,
    recorded_by VARCHAR(255) NOT NULL
);

-- 9. Complaints & Audit
CREATE TABLE IF NOT EXISTS complaints (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    ticket_no VARCHAR(64) UNIQUE NOT NULL,
    household_id VARCHAR(64) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    category VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(32) DEFAULT 'OPEN',
    priority VARCHAR(32) DEFAULT 'MEDIUM',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolution_notes TEXT,
    resolved_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    actor_name VARCHAR(255) NOT NULL,
    actor_role VARCHAR(64) NOT NULL,
    action VARCHAR(128) NOT NULL,
    target_entity VARCHAR(128) NOT NULL,
    details TEXT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Performance Indexes (Section 75)
CREATE INDEX IF NOT EXISTS idx_households_tenant ON households(tenant_id);
CREATE INDEX IF NOT EXISTS idx_households_rt ON households(rt_id);
CREATE INDEX IF NOT EXISTS idx_pickup_tenant_status ON pickup_requests(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_pickup_household ON pickup_requests(household_id);
CREATE INDEX IF NOT EXISTS idx_bank_tx_household ON waste_bank_transactions(household_id);
CREATE INDEX IF NOT EXISTS idx_point_tx_household ON green_point_transactions(household_id);
CREATE INDEX IF NOT EXISTS idx_complaints_tenant_status ON complaints(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_time ON audit_logs(tenant_id, timestamp);
