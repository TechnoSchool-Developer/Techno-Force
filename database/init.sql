-- ==============================================================================
-- TECHNO SALES V1.0 — POSTGRESQL + POSTGIS CORE DATABASE INITIALIZATION DDL
-- Scope: Strictly 100 Field Sales Executives & Corporate Management
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 2. USERS & AUTHENTICATION TABLE
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_code VARCHAR(20) UNIQUE NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('SALES_REP', 'MANAGER', 'ADMIN')),
    assigned_manager_id UUID REFERENCES users(id),
    device_uuid VARCHAR(100),
    device_model VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. VEHICLE REGISTRATION (Bike vs Car rates)
CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    vehicle_type VARCHAR(10) NOT NULL CHECK (vehicle_type IN ('BIKE', 'CAR')),
    registration_number VARCHAR(20) NOT NULL,
    make_model VARCHAR(50),
    per_km_rate NUMERIC(6, 2) NOT NULL DEFAULT 3.50,
    is_default BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. ATTENDANCE & ODOMETER SHIFTS
CREATE TABLE IF NOT EXISTS attendance_shifts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    vehicle_id UUID REFERENCES vehicles(id),
    
    -- Check-in
    check_in_time TIMESTAMP WITH TIME ZONE NOT NULL,
    start_odometer_km NUMERIC(8, 1) NOT NULL,
    start_odometer_photo_url VARCHAR(255) NOT NULL,
    check_in_latitude NUMERIC(10, 7) NOT NULL,
    check_in_longitude NUMERIC(10, 7) NOT NULL,
    check_in_location GEOMETRY(Point, 4326),
    
    -- Check-out
    check_out_time TIMESTAMP WITH TIME ZONE,
    end_odometer_km NUMERIC(8, 1),
    end_odometer_photo_url VARCHAR(255),
    check_out_latitude NUMERIC(10, 7),
    check_out_longitude NUMERIC(10, 7),
    check_out_location GEOMETRY(Point, 4326),
    
    -- Metrics & Audit
    total_odometer_km NUMERIC(8, 1) GENERATED ALWAYS AS (end_odometer_km - start_odometer_km) STORED,
    total_gps_calculated_km NUMERIC(8, 1) DEFAULT 0.0,
    km_discrepancy_percentage NUMERIC(5, 2) DEFAULT 0.0,
    approval_status VARCHAR(20) DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'FLAGGED', 'REJECTED')),
    approved_by UUID REFERENCES users(id),
    approval_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. REAL-TIME GPS TELEMETRY
CREATE TABLE IF NOT EXISTS location_telemetry (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id) ON DELETE CASCADE,
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    geom GEOMETRY(Point, 4326) NOT NULL,
    speed_kmh NUMERIC(5, 2) DEFAULT 0.0,
    accuracy_meters NUMERIC(5, 1) DEFAULT 5.0,
    battery_percentage SMALLINT DEFAULT 100,
    is_charging BOOLEAN DEFAULT FALSE,
    is_mock_location BOOLEAN DEFAULT FALSE
);

-- 6. SCHOOL CLIENTS & PROSPECTS
CREATE TABLE IF NOT EXISTS schools (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    school_name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(100),
    contact_phone VARCHAR(15),
    address TEXT,
    city VARCHAR(50),
    geom GEOMETRY(Point, 4326),
    assigned_sales_rep_id UUID REFERENCES users(id),
    status VARCHAR(20) DEFAULT 'PROSPECT' CHECK (status IN ('PROSPECT', 'CONTACTED', 'PITCHED', 'CONTRACTED', 'RENEWAL_DUE')),
    contract_start_date DATE,
    contract_renewal_date DATE,
    annual_contract_value NUMERIC(10, 2) DEFAULT 0.00,
    payment_collection_due_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. CLIENT VISITS & MEETING LOGS
CREATE TABLE IF NOT EXISTS client_visits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id) ON DELETE CASCADE,
    school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
    arrival_time TIMESTAMP WITH TIME ZONE NOT NULL,
    departure_time TIMESTAMP WITH TIME ZONE,
    visit_purpose VARCHAR(50) NOT NULL,
    notes TEXT,
    meeting_person VARCHAR(100),
    payment_collected NUMERIC(10, 2) DEFAULT 0.00,
    payment_mode VARCHAR(20) DEFAULT 'NONE' CHECK (payment_mode IN ('CASH', 'CHEQUE', 'NEFT', 'UPI', 'NONE')),
    school_photo_url VARCHAR(255),
    visit_location GEOMETRY(Point, 4326),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. DAILY TRAVEL & FIELD EXPENSES
CREATE TABLE IF NOT EXISTS expense_claims (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id) ON DELETE CASCADE,
    claim_date DATE NOT NULL,
    expense_category VARCHAR(30) NOT NULL CHECK (expense_category IN ('FUEL_ALLOWANCE', 'PARKING', 'TOLL', 'CLIENT_FOOD', 'LODGING', 'MISC')),
    claimed_amount NUMERIC(8, 2) NOT NULL,
    approved_amount NUMERIC(8, 2),
    receipt_photo_url VARCHAR(255),
    notes TEXT,
    approval_status VARCHAR(20) DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. ANTI-MALPRACTICE & INTEGRITY ALERTS
CREATE TABLE IF NOT EXISTS malpractice_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id) ON DELETE CASCADE,
    alert_type VARCHAR(50) NOT NULL CHECK (alert_type IN (
        'MOCK_GPS_DETECTED', 
        'STATIONARY_2_HOURS', 
        'ODOMETER_KM_MISMATCH', 
        'DEVICE_UNAUTHORIZED', 
        'SPEED_ANOMALY', 
        'LOCATION_OFF'
    )),
    severity VARCHAR(10) NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_resolved BOOLEAN DEFAULT FALSE,
    resolution_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. SYSTEM CONFIGURATION & THRESHOLDS
CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(50) PRIMARY KEY,
    value VARCHAR(255) NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- DEFAULT SETTINGS SEED
INSERT INTO system_settings (key, value, description) VALUES
    ('bike_per_km_rate', '3.50', 'Travel allowance rate for two wheelers in INR/KM'),
    ('car_per_km_rate', '8.00', 'Travel allowance rate for four wheelers in INR/KM'),
    ('stationary_dwell_minutes', '120', 'Threshold minutes stationary to trigger malpractice alert'),
    ('stationary_radius_meters', '50', 'Radius in meters considered stationary'),
    ('odometer_tolerance_percent', '25', 'Max allowed deviation between claimed KM and GPS distance')
ON CONFLICT (key) DO NOTHING;

-- PERFORMANCE & GEOMETRY SPATIAL INDEXES
CREATE INDEX IF NOT EXISTS idx_telemetry_geom ON location_telemetry USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_telemetry_user_time ON location_telemetry (user_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_shifts (user_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_schools_geom ON schools USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_malpractice_user_unresolved ON malpractice_alerts (user_id) WHERE is_resolved = FALSE;
CREATE INDEX IF NOT EXISTS idx_visits_user ON client_visits (user_id, arrival_time DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_user_shift ON expense_claims (user_id, shift_id);
