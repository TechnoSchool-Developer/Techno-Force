# TECHNO SALES VERSION 1.0 — COMPLETE SYSTEM BLUEPRINT & TECHNICAL SPECIFICATION
**System Title:** Techno Sales Workforce Automation & Tracking Platform  
**Target Release:** Version 1.0 (Production-Ready)  
**Target Audience:** Engineering, DevOps, Product Management & Executive Leadership  
**User Base:** 100 Field Sales Executives & Corporate Management  
**Infrastructure Target:** 100% Self-Hosted, $0.00/Month Recurring Costs  

---

## 1. EXECUTIVE & PRODUCT ARCHITECTURE

### 1.1 Core Mission & Scope
Techno Sales V1.0 is a specialized enterprise mobile and web platform engineered for 100 field sales executives and company administrators. It eliminates corporate time-theft, automates travel allowance calculations through tamper-proof odometer image capture, enforces anti-malpractice rules, and manages school visit pipelines with zero recurring software licensing costs.

### 1.2 User Roles & Access Control (RBAC)
1. **Field Sales Executive (Mobile App User):**
   - Daily attendance check-in / check-out with vehicle registration selection and live odometer camera capture.
   - Live GPS tracking during active shift.
   - Client school visit planning, check-in at school premises, and interaction logging.
   - Daily travel and refreshment expense claims with receipt camera uploads.
   - Leave requests, target vs. achievement dashboard, and payment/renewal collection reminders.
2. **Sales Manager / Area Head (Web & Mobile Viewer):**
   - Team radar view: Real-time map displaying location, battery, speed, and status of assigned sales reps.
   - Odometer photo verification and instant expense approval/rejection.
   - Review of daily client school visit logs and route history replay.
   - Real-time stationary dwell alerts (flagging reps stationary for 2+ hours).
3. **Super Admin / CEO (Web Command Center):**
   - Full organization visibility, system configuration, per-KM fuel reimbursement rates (Bike vs. Car).
   - Anti-malpractice rule configuration and audit trail investigations.
   - Monthly consolidated payroll & travel reimbursement export (CSV / Excel).
   - School contract renewals, payment pipeline, and sales conversion analytics.

---

## 2. DETAILED SYSTEM ARCHITECTURE & COMPONENT TOPOLOGY

### 2.1 Complete Architectural Topology Diagram
```
                     +---------------------------------------+
                     |       Field Sales Mobile App          |
                     |  (Flutter 3.x - Android & iOS Native) |
                     +-------------------+-------------------+
                                         |
                       Encrypted HTTPS / WSS Connection
                                         |
                                         v
                     +---------------------------------------+
                     |    Cloudflare Zero Trust Free Tunnel  |
                     |  (No Open Inbound Ports / Free SSL)   |
                     +-------------------+-------------------+
                                         |
                               Local Unix Socket
                                         |
                                         v
                     +---------------------------------------+
                     |       Nginx Edge Reverse Proxy        |
                     |   SSL Termination, Rate Limiting,     |
                     |   Static Content & Tile Caching       |
                     +---------+-------------------+---------+
                               |                   |
            API Requests /v1   |                   | Web Dashboard (Port 3000)
                               v                   v
+--------------------------------------+   +------------------------------------+
|       Core API Service Engine        |   |    Management Command Center       |
|    (NestJS / Node.js 20 LTS API)     |   |   (Next.js 14 / Tailwind CSS)      |
|--------------------------------------|   |------------------------------------|
| • Auth & Device UUID Fingerprinting  |   | • CEO Live Radar Map (Leaflet/OSM) |
| • Check-in/Out & Odometer Service    |   | • Route Replay & Breadcrumb Player |
| • Anti-Malpractice & Dwell Detector  |   | • Odometer Photo & Claim Approvals |
| • School Visit & Collection Tracker  |   | • Monthly Travel & Payroll Reports |
+-------+------------------+-----------+   +------------------------------------+
        |                  |
        | File Writes      | Database Queries (Pool)
        v                  v
+-------------------+   +------------------------------------+
| Local Disk System |   |     PostgreSQL 16 Relational DB    |
|  /data/uploads/   |   |        (With PostGIS Extension)    |
|-------------------|   |------------------------------------|
| • Odometer Photos |   | • Users, Roles, Vehicle Registry   |
| • Expense Receipts|   | • Spatial Telemetry (GIS Points)   |
| • Auto WebP Compr.|   | • Visits, Geofences, Audit Logs    |
+-------------------+   +------------------+-----------------+
                                           |
                                 In-Memory Caching & PubSub
                                           |
                                           v
                        +------------------------------------+
                        |           Redis 7 Alpine           |
                        | • JWT Session Blacklist            |
                        | • Real-Time Location Cache         |
                        | • Anti-Malpractice Dwell Timers    |
                        +------------------------------------+
```

---

## 3. COMPLETE DATABASE SCHEMA SPECIFICATION (POSTGRESQL + POSTGIS)

The relational schema is normalized, optimized for spatial queries using PostGIS, and protected by cascading foreign keys and spatial indexes.

```sql
-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 2. USERS & AUTHENTICATION
CREATE TABLE users (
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

-- 3. VEHICLE REGISTRATION
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    vehicle_type VARCHAR(10) NOT NULL CHECK (vehicle_type IN ('BIKE', 'CAR')),
    registration_number VARCHAR(20) NOT NULL,
    make_model VARCHAR(50),
    per_km_rate NUMERIC(6, 2) NOT NULL, -- e.g., 3.50 for Bike, 8.00 for Car
    is_default BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. ATTENDANCE & ODOMETER VERIFICATION
CREATE TABLE attendance_shifts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    vehicle_id UUID REFERENCES vehicles(id),
    
    -- Check-in Details
    check_in_time TIMESTAMP WITH TIME ZONE NOT NULL,
    start_odometer_km NUMERIC(8, 1) NOT NULL,
    start_odometer_photo_url VARCHAR(255) NOT NULL,
    check_in_latitude NUMERIC(10, 7) NOT NULL,
    check_in_longitude NUMERIC(10, 7) NOT NULL,
    check_in_location GEOMETRY(Point, 4326),
    
    -- Check-out Details
    check_out_time TIMESTAMP WITH TIME ZONE,
    end_odometer_km NUMERIC(8, 1),
    end_odometer_photo_url VARCHAR(255),
    check_out_latitude NUMERIC(10, 7),
    check_out_longitude NUMERIC(10, 7),
    check_out_location GEOMETRY(Point, 4326),
    
    -- Calculated Metrics
    total_odometer_km NUMERIC(8, 1) GENERATED ALWAYS AS (end_odometer_km - start_odometer_km) STORED,
    total_gps_calculated_km NUMERIC(8, 1),
    km_discrepancy_percentage NUMERIC(5, 2),
    approval_status VARCHAR(20) DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'FLAGGED', 'REJECTED')),
    approved_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. REAL-TIME GPS TELEMETRY (PARTITIONED QUARTERLY)
CREATE TABLE location_telemetry (
    id BIGSERIAL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id) ON DELETE CASCADE,
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    geom GEOMETRY(Point, 4326) NOT NULL,
    speed_kmh NUMERIC(5, 2),
    accuracy_meters NUMERIC(5, 1),
    battery_percentage SMALLINT,
    is_charging BOOLEAN,
    is_mock_location BOOLEAN DEFAULT FALSE,
    PRIMARY KEY (id, recorded_at)
) PARTITION BY RANGE (recorded_at);

-- 6. SCHOOL CLIENTS & PROSPECTS
CREATE TABLE schools (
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
    annual_contract_value NUMERIC(10, 2),
    payment_collection_due_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. CLIENT VISITS & MEETING LOGS
CREATE TABLE client_visits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id),
    school_id UUID REFERENCES schools(id),
    arrival_time TIMESTAMP WITH TIME ZONE NOT NULL,
    departure_time TIMESTAMP WITH TIME ZONE,
    visit_purpose VARCHAR(50) NOT NULL,
    notes TEXT,
    meeting_person VARCHAR(100),
    payment_collected NUMERIC(10, 2) DEFAULT 0.00,
    payment_mode VARCHAR(20) CHECK (payment_mode IN ('CASH', 'CHEQUE', 'NEFT', 'UPI', 'NONE')),
    school_photo_url VARCHAR(255),
    visit_location GEOMETRY(Point, 4326),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. DAILY TRAVEL & FIELD EXPENSES
CREATE TABLE expense_claims (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id),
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

-- 9. ANTI-MALPRACTICE & FRAUD ALERTS
CREATE TABLE malpractice_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES attendance_shifts(id),
    alert_type VARCHAR(50) NOT NULL CHECK (alert_type IN (
        'MOCK_GPS_DETECTED', 
        'STATIONARY_2_HOURS', 
        'ODOMETER_KM_MISMATCH', 
        'DEVICE_UNAUTHORIZED', 
        'SPEED_ANOMALY', 
        'LOCATION_OFF'
    )),
    severity VARCHAR(10) NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    details JSONB NOT NULL,
    is_resolved BOOLEAN DEFAULT FALSE,
    resolution_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- SPATIAL & PERFORMANCE INDEXES
CREATE INDEX idx_telemetry_geom ON location_telemetry USING GIST(geom);
CREATE INDEX idx_telemetry_user_time ON location_telemetry (user_id, recorded_at DESC);
CREATE INDEX idx_attendance_user_date ON attendance_shifts (user_id, shift_date);
CREATE INDEX idx_schools_geom ON schools USING GIST(geom);
CREATE INDEX idx_malpractice_user_unresolved ON malpractice_alerts (user_id) WHERE is_resolved = FALSE;
```

---

## 4. DETAILED API ENDPOINT SPECIFICATIONS (REST + WEBSOCKETS)

### 4.1 Authentication & Device Binding
* `POST /v1/auth/login`
  * Body: `{ employee_code, password, device_uuid, device_model }`
  * Logic: Validates password, checks device UUID match. If first login, binds device; if different device, flags security challenge. Returns JWT Access Token (8 hr expiry).
* `POST /v1/auth/refresh`
  * Refresh expired access token using stored refresh token.

### 4.2 Attendance & Odometer Verification
* `POST /v1/attendance/check-in`
  * Multipart Form: `vehicle_id`, `start_odometer_km`, `latitude`, `longitude`, `file (odometer photo)`
  * Logic: Verifies live camera origin (no gallery upload allowed), compresses image to WebP (`/data/uploads/odometer/YYYY/MM/`), records starting GPS location, initializes active shift.
* `POST /v1/attendance/check-out`
  * Multipart Form: `shift_id`, `end_odometer_km`, `latitude`, `longitude`, `file (end odometer photo)`
  * Logic: Computes `end_km - start_km`, calculates total GPS breadcrumb distance from PostGIS, determines discrepancy percentage. If `discrepancy > 25%`, flags shift as `KM_DISCREPANCY_FLAGGED`.
* `GET /v1/attendance/status`
  * Returns active shift status, duration, and today's tracked distance.

### 4.3 GPS Telemetry & Live Tracking
* `POST /v1/telemetry/ping-batch`
  * Body: `[ { lat, lng, recorded_at, speed, accuracy, battery, is_mock } ]`
  * Logic: Accepts batched GPS pings from mobile background service. Validates `is_mock == false`. Updates Redis geospatial cache (`GEOADD`) for instant radar queries and persists into partitioned PostgreSQL table.
* `WS /v1/tracking/live` (WebSocket)
  * Real-time telemetry broadcast feed for the Admin Command Center Map.

### 4.4 School Pipeline & Visits
* `GET /v1/schools/my-pipeline`
  * Retrieves assigned schools categorized by status (Prospect, Contracted, Renewal Due).
* `POST /v1/visits/check-in`
  * Body: `{ school_id, latitude, longitude, visit_purpose }`
  * Verifies sales rep is within 200m radius of school coordinates.
* `POST /v1/visits/submit-log`
  * Body: `{ visit_id, notes, meeting_person, payment_collected, payment_mode, school_photo }`
  * Updates visit completion and payment collection logs.

### 4.5 Travel Expenses
* `POST /v1/expenses/claim`
  * Multipart Form: `{ shift_id, category, claimed_amount, notes, receipt_file }`
  * Uploads receipt image, validates per-KM vehicle allowance, places claim into Manager Approval Queue.
* `GET /v1/expenses/summary`
  * Daily and monthly expense totals for mobile user.

### 4.6 Anti-Malpractice & Alerts (Manager / Admin)
* `GET /v1/malpractice/alerts`
  * Query params: `{ severity, status, date }`
* `POST /v1/malpractice/resolve`
  * Body: `{ alert_id, resolution_notes }`

---

## 5. ANTI-MALPRACTICE & INTEGRITY ENGINE RULES

The anti-malpractice engine runs continuously as an asynchronous background worker inside NestJS:

```
+-----------------------------------------------------------------------------------+
|                           ANTI-MALPRACTICE RULES ENGINE                           |
+--------------------------+------------------------------------+-------------------+
| Condition / Event        | Detection Mechanism                | Action Taken      |
+--------------------------+------------------------------------+-------------------+
| 1. Stationary > 2 Hours  | Background worker checks GPS pings | Alert trigger sent|
|    at same coordinate    | in Redis. If distance between pings| to Area Manager;  |
|    during active shift   | < 50 meters for 120 consecutive    | Push notification |
|                          | minutes without an active visit.   | to Sales Rep.     |
+--------------------------+------------------------------------+-------------------+
| 2. Mock GPS / Fake       | Android `Location.isFromMockProvider`| Immediate check-in|
|    Location Apps         | & iOS fake coordinate hook check.  | rejection & logged|
|                          |                                    | Critical Alert.   |
+--------------------------+------------------------------------+-------------------+
| 3. Odometer Tampering /  | Distance difference:               | Automatically     |
|    KM Over-claiming      | ABS(Odometer KM - GPS Traveled KM) | marks attendance  |
|                          | exceeding 25% tolerance.           | as FLAGGED.       |
+--------------------------+------------------------------------+-------------------+
| 4. Gallery Photo Upload  | Camera intent strictly enforces live| Disallows file    |
|    for Odometer/Receipts | EXIF capture; prevents picking old | picker selection; |
|                          | images from device storage.        | captures timestamp|
+--------------------------+------------------------------------+-------------------+
| 5. Multi-Device Fraud    | Compares device hardware UUID with | Denies session;   |
|    (Buddy Punching)      | user's registered device fingerprint| requires Manager  |
|                          |                                    | device reset.     |
+--------------------------+------------------------------------+-------------------+
```

---

## 6. SELF-HOSTED INFRASTRUCTURE & DOCKER DEPLOYMENT BLUEPRINT

### 6.1 Production `docker-compose.yml` Architecture
All services run locally inside an optimized Docker environment with persistent volume mapping:

```yaml
version: '3.8'

services:
  # 1. Edge Reverse Proxy & Static Cache
  nginx:
    image: nginx:alpine
    container_name: techno_nginx
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - /data/uploads:/data/uploads:ro
    depends_on:
      - backend
      - web

  # 2. NestJS Core API Engine
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: techno_backend
    restart: unless-stopped
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgres://techno_user:SecurePass2026!@postgres:5432/techno_sales
      - REDIS_URL=redis://redis:6379
      - UPLOAD_STORAGE_PATH=/data/uploads
      - JWT_SECRET=ProductionSuperSecretKey2026
    volumes:
      - /data/uploads:/data/uploads
    depends_on:
      - postgres
      - redis

  # 3. Next.js Management Web Dashboard
  web:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: techno_web
    restart: unless-stopped
    environment:
      - NEXT_PUBLIC_API_URL=https://sales.technoschool.com/v1
      - NEXT_PUBLIC_OSM_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
    depends_on:
      - backend

  # 4. PostgreSQL 16 + PostGIS Relational Database
  postgres:
    image: postgis/postgis:16-3.4-alpine
    container_name: techno_postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: techno_sales
      POSTGRES_USER: techno_user
      POSTGRES_PASSWORD: SecurePass2026!
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    command: >
      postgres -c max_connections=200
               -c shared_buffers=2GB
               -c effective_cache_size=6GB
               -c work_mem=16MB
               -c maintenance_work_mem=512MB

  # 5. Redis In-Memory Cache & Location Buffer
  redis:
    image: redis:7-alpine
    container_name: techno_redis
    restart: unless-stopped
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes --maxmemory 512mb --maxmemory-policy allkeys-lru

  # 6. Cloudflare Zero Trust Free Ingress Tunnel
  cloudflared:
    image: cloudflare/cloudflared:latest
    container_name: techno_cloudflared
    restart: unless-stopped
    command: tunnel run --token YOUR_CLOUDFLARE_FREE_TUNNEL_TOKEN
    depends_on:
      - nginx

volumes:
  postgres_data:
  redis_data:
```

---

## 7. 6-TO-8 WEEK EXECUTION SCHEDULE & WORK BREAKDOWN

```
========================================================================================
WEEKS 1–2: INFRASTRUCTURE & BACKEND CORE FOUNDATION
• Setup Docker containers (PostgreSQL 16 + PostGIS, Redis 7, Nginx).
• Implement database migrations (Users, Vehicles, Shifts, Telemetry, Schools, Expenses).
• Local disk upload service with WebP image compression (/data/uploads/).
• User authentication & device hardware UUID binding logic.
• Cloudflare Zero Trust Tunnel deployment for secure HTTPS external access.
----------------------------------------------------------------------------------------
WEEKS 3–4: MOBILE APP CORE & ODOMETER VERIFICATION
• Flutter mobile project scaffolding (Clean Architecture: UI, Bloc, Repository).
• Mandatory live camera module for Start KM / End KM odometer readings.
• Vehicle selection (Bike/Car) & registration number logger.
• Daily attendance check-in & check-out flow with local offline SQLite fallback.
----------------------------------------------------------------------------------------
WEEKS 5–6: ANTI-MALPRACTICE & REAL-TIME GPS ENGINE
• Android/iOS background battery-optimized GPS service (1 ping/min during active duty).
• Anti-cheat algorithms: Mock location provider detection & clock tampering filters.
• Asynchronous 2-Hour Stationary Dwell Alert worker.
• Travel expense submission module with camera receipt capture.
----------------------------------------------------------------------------------------
WEEKS 7–8: WEB COMMAND CENTER, TESTING & PRODUCTION ROLLOUT
• Next.js 14 Web Command Center with OpenStreetMap & Leaflet interactive radar map.
• Manager approval interface for odometer photos and travel expense claims.
• Consolidated CSV/PDF payroll & travel allowance report generator.
• Closed field trial with 5 representative sales executives.
• Full production rollout to all 100 field sales executives.
========================================================================================
```

---

## 8. SUMMARY MATRIX: DELIVERABLES & TECHNICAL STACK

| System Layer | Selected Technology | Commercial / Paid Alternative | Financial Impact |
| :--- | :--- | :--- | :--- |
| **Mobile App** | **Flutter 3.x (Dart)** | Native Swift / Kotlin separate apps | Single codebase saves 50% dev time |
| **Web Dashboard** | **Next.js 14 / Tailwind CSS** | Proprietary SaaS portals | Zero per-seat monthly license fees |
| **API Backend** | **NestJS (Node.js 20 LTS)** | Cloud Functions / AWS Lambdas | Predictable, zero per-invocation bills |
| **Database** | **PostgreSQL 16 + PostGIS** | Amazon RDS PostgreSQL | Zero database rental ($0/mo) |
| **Cache & PubSub** | **Redis 7 (Alpine)** | AWS ElastiCache | In-memory speed at $0/mo |
| **Maps & Tracking** | **OpenStreetMap + Leaflet** | Google Maps Platform | **Saves ₹2.10 Lakhs/year ($2,520)** |
| **File Storage** | **Local Disk (`/data/uploads/`)** | Amazon S3 + Egress fees | **Saves ₹25,000/year ($300)** |
| **Ingress & SSL** | **Cloudflare Tunnel (`cloudflared`)** | Paid Static IP + Commercial SSL | **Saves ₹20,000/year ($240)** |
| **Total Recurring** | **$0.00 / Month (₹0.00)** | Commercial Stack ($615/mo) | **Total Yearly Savings: ₹6.12 Lakhs** |
