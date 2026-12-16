# Techno School (App Edition) – Comprehensive Architecture, Zoho People Analysis & Implementation Blueprint

---

**Project Title:** Techno School – Smart Workforce & Operations Platform (Mobile & Web App Edition)  
**Target User Base:** Up to 100 Active Users (Field Executives, Teachers, Drivers, Admin)  
**Deployment Infrastructure:** Self-Hosted on Existing 1 TB Server ($0.00 / month)  
**Recurring Software / Map Cost:** **$0.00 / Month (100% Free & Open-Source)**  
**Documentation Version:** 2.0.0 (Enhanced Field & Vehicle Edition)  

---

## 1. Executive Summary & Project Overview

### 1.1 Project Summary
**Techno School** is a specialized, mobile-first Workforce and Operations Management platform inspired by the core strengths of **Zoho People**, but specifically re-architected for field mobility, school operations, vehicle-based travel tracking, and automated daily task scheduling.

While conventional HR platforms like Zoho People cater to stationary desk workers, Techno School directly solves the challenges of a mobile workforce:
1. **Field Attendance & Travel Verification:** Staff traveling by bike, car, or school van can log daily odometer (KM) readings, capture vehicle registration numbers, and verify business travel.
2. **Built-In Expense Reimbursement Tracker:** Staff submit fuel, transit, and daily incidental expenses directly from the app with receipt photo uploads, automated per-KM calculation, and supervisor approval.
3. **Zero-Cost Live Tracking & Map Engine:** Complete real-time location and route breadcrumbs powered by **MapLibre GL / OpenStreetMap (OSM)**, completely avoiding expensive Google Maps Platform API billing.
4. **Anti-Malpractice Telemetry Engine:** Proactively identifies mock location apps, GPS spoofing, stationary dwell dormancy (>2 hours in same location without assignment), and odometer tampering.
5. **AI-Powered Daily Operational Morning Planner:** Generates daily teacher substitution plans, field visitation routes, and administrative task lists every morning at 06:30 AM.
6. **Automated Reminders & Escalations:** Multi-channel alerts (free Firebase Push & self-hosted WhatsApp) for student fee collections, school affiliation renewals, and overdue task deadlines.

---

## 2. In-Depth Zoho People Competitor Analysis & Enhancements

Zoho People was examined across its core modules to understand where it succeeds and where it falls short for this specific field and school mobile use case:

```
+---------------------------------------------------------------------------------------------------+
|               ZOHO PEOPLE (Generic Enterprise HR)  vs.  TECHNO SCHOOL (Mobile Field & School App) |
+---------------------------------------------------------------------------------------------------+
|  1. Vehicle & KM Tracking | None. Requires separate integration  -> Native Vehicle #, Odometer    |
|                           | with Zoho Expense ($$$ per user)        photo, start/end KM, fuel calc|
|  2. Expense Reimbursements| Separate paid Zoho Expense add-on   -> Native Expense Tracker with    |
|                           | ($3-$5/user/month)                      receipt upload & per-KM rates |
|  3. Map & Live Tracking   | Limited breadcrumbs for field staff; -> Live vector map via Open-     |
|                           | Google Maps API billing surprises       StreetMap / MapLibre ($0 Free)|
|  4. Anti-Malpractice      | Basic IP restrictions; easily        -> Heuristic Engine (Mock GPS,   |
|                           | bypassed by fake GPS apps               2-hr dwell alert, jump checks)|
|  5. Operational Planning  | None; strictly manual timesheets     -> AI Daily Morning Planner      |
|                           |                                         (Automated 06:30 AM schedule) |
|  6. Payment & Renewals    | Corporate CRM integration required   -> Built-in Student Fee Reminders|
|                           |                                         & Statutory Renewal Tracking  |
|  7. Pricing (100 Users)   | $150 to $500 EVERY MONTH             -> EXACTLY $0.00 / MONTH (FREE!)  |
+---------------------------------------------------------------------------------------------------+
```

### Detailed Analysis of Zoho People Modules vs. Techno School:

#### 1. Employee Directory & Profiles
- **Zoho People:** Standard corporate directory, personal details, document attachments, reporting hierarchy.
- **Limitation for Field/Schools:** Lacks vehicle allocation records, driving license validity tracking, vehicle registration numbers (bike/car), and academic subject profiles.
- **Techno School Enhancement:** Comprehensive profile storing vehicle type (Bike, Car, Van), vehicle registration number, driving license expiry alerts, and academic teaching specializations.

#### 2. Attendance & Check-in / Check-out
- **Zoho People:** Web check-in, basic mobile punch, biometric kiosk sync.
- **Limitation for Field/Schools:** Does not capture vehicle odometer readings or travel mode at check-in.
- **Techno School Enhancement:** **Vehicle-Aware Check-in**. When punching in, mobile app prompts:
  - Transport mode (Bike, Car, Public, Walking).
  - Vehicle Registration Number.
  - Starting Odometer (KM) reading with optional odometer photo.
  - Ending KM reading at check-out, automatically calculating reimbursable travel distance.

#### 3. GPS & Live Location Tracking
- **Zoho People:** Periodic location logs for field sales reps; relies on third-party mapping providers.
- **Limitation for Field/Schools:** Google Maps API costs scale aggressively ($5 to $7 per 1,000 map loads), leading to unexpected monthly cloud bills.
- **Techno School Enhancement:** **100% Free Self-Hosted Mapping**. Uses vector tiles from **OpenStreetMap (OSM)** and **MapLibre GL**. Continuous live tracking for traveling staff and school vans with zero API charges.

#### 4. Anti-Cheating & Malpractice Detection
- **Zoho People:** Basic IP address restriction and manual timesheet approvals.
- **Limitation for Field/Schools:** Vulnerable to Android fake GPS apps (Mock Location), emulator spoofing, and staff idling at coffee shops during work hours.
- **Techno School Enhancement:** **Configurable Heuristic Engine**:
  - Detects and rejects punches when Android `isFromMockProvider()` is true.
  - **Rule 1:** *If staff member remains stationary at the same coordinates for > 2 hours during active working hours without an assigned task, generate an automated supervisory alert.*
  - **Rule 2:** *If travel velocity between two consecutive pings exceeds 120 km/h (impossible teleportation), flag as high-risk anomaly.*

#### 5. Expense Tracking & Reimbursement
- **Zoho People:** Requires a completely separate subscription to Zoho Expense ($3–$5/user/month).
- **Techno School Enhancement:** **Built-in Expense Ledger**:
  - Staff log travel expenses, toll fees, parking receipts, and stationery costs directly within the mobile app.
  - Automated distance calculation based on verified GPS travel vs. reported odometer KM.
  - One-click supervisor verification and approval queue.

#### 6. Daily Operations Planning & Substitution
- **Zoho People:** None. Managers must manually message staff or reassign tickets.
- **Techno School Enhancement:** **AI Morning Operational Planner (06:30 AM Daily)**:
  - Scans approved leaves, pending tasks, and academic timetables.
  - Automatically calculates substitute teachers for absent faculty and assigns daily travel itineraries for field executives before 07:00 AM.

#### 7. Automated Reminders & Statutory Renewals
- **Zoho People:** Generic email reminders for timesheet submission.
- **Techno School Enhancement:**
  - **Fee Collection Reminders:** Automated WhatsApp and Push notification cascades to parents for overdue student tuition fees.
  - **School & Fleet Renewals:** 90-day, 60-day, and 30-day alerts for CBSE/ICSE affiliation licenses, vehicle RTO fitness certificates, and fire safety NOCs.

---

## 3. Technology Stack & Zero-Cost Architecture

```
                                  [ MOBILE USERS (100 STAFF) ]
                                  (Flutter App - Android / iOS)
                                               |
                                               v
                          (Free Cloudflare Zero Trust Secure Tunnel)
                                               |
+---------------------------------------------------------------------------------------------+
|                             YOUR EXISTING 1TB ON-PREMISE SERVER                             |
+---------------------------------------------------------------------------------------------+
|  [PORT 80 / 443] Nginx Reverse Proxy + Free Let's Encrypt SSL                               |
+---------------------------------------------------------------------------------------------+
                               |                               |
                               v                               v
    +--------------------------------------+       +--------------------------------------+
    |      Next.js 14 Web Dashboard        |       |        NestJS Backend API            |
    |      (Principal, Trustee, Admin)     |       |        (REST API + WebSockets)       |
    |      Port 3000 (Docker Container)    |       |        Port 4000 (Docker Container)  |
    +--------------------------------------+       +--------------------------------------+
                                                               |
                               +-------------------------------+------------------------------+
                               |                               |                              |
                               v                               v                              v
    +------------------------------------+   +------------------------------------+   +-------------------+
    |    PostgreSQL 16 + PostGIS         |   |         Redis 7 In-Memory          |   |   MinIO Storage   |
    |    Port 5432 (Docker Volume)       |   |         Port 6379 (Docker)         |   |   Port 9000 (S3 API)  |
    |    Relational DB & GPS Polygons    |   |         Live GPS Cache & Queues    |   |   Receipts & Photos   |
    +------------------------------------+   +------------------------------------+   +-------------------+
```

### Complete Technology Selection (100% Free & Open-Source):
1. **Mobile Application:** **Flutter 3.x (Dart)**. Single codebase compiling natively for Android and iOS. Native background geolocation, camera access for odometer/receipt captures, and offline SQLite caching.
2. **Web Management Portal:** **Next.js 14+ / TypeScript / Tailwind CSS**. Fast server-rendered operational dashboard for leadership.
3. **Backend API & Real-Time Gateway:** **NestJS / Node.js 20 LTS**. Modular TypeScript architecture with WebSocket streaming for live map tracking.
4. **Primary Database & Spatial Engine:** **PostgreSQL 16 with PostGIS**. Industry-standard relational integrity for attendance, vehicle KM logs, and cadastral campus geofences (`ST_Contains`, `ST_DWithin`).
5. **In-Memory Cache & Job Queue:** **Redis 7 + BullMQ**. Buffers high-frequency GPS pings in memory (`GEOADD`) so hard drives are never stressed; manages background notification queues.
6. **Object & Media Storage:** **MinIO (Self-Hosted S3 Replacement)**. Stores odometer photos, expense receipts, and staff documents directly on your 1 TB hard drive.
7. **Mapping & Geocoding Engine:** **OpenStreetMap (OSM) & MapLibre GL**. Free vector map tiles and routing with **$0 Google Maps API costs**.
8. **Notifications:**
   - **Mobile Push:** **Google Firebase Cloud Messaging (FCM)** (100% Free with unlimited push messages).
   - **WhatsApp Automation:** **Self-Hosted Evolution API / WPPConnect** (Free WhatsApp gateway connected to school phone number).

---

## 4. Do We Need to Pay Any Third-Party Fees? (Cost Breakdown)

```
+---------------------------------------------------------------------------------------+
|                       THIRD-PARTY SERVICE FEE EVALUATION MATRIX                       |
+---------------------------------------------------------------------------------------+
|  SERVICE / API             | STANDARD PAID PROVIDER    | TECHNO SCHOOL $0 REPLACEMENT |
+----------------------------+---------------------------+------------------------------+
|  Maps & Live GPS Display   | Google Maps JavaScript API| OpenStreetMap + MapLibre GL  |
|                            | ($7.00 per 1,000 loads)   | ($0.00 / Month - FREE)       |
|  Geocoding & Reverse Geo   | Google Geocoding API      | Open-Source Nominatim / OSM  |
|                            | ($5.00 per 1,000 calls)   | ($0.00 / Month - FREE)       |
|  Database Cloud Hosting    | AWS RDS PostgreSQL        | Self-Hosted PostgreSQL on    |
|                            | ($180.00 / Month)         | your 1TB Server ($0.00 FREE) |
|  Compute & App Hosting     | AWS ECS / Heroku          | Docker on your 1TB Server    |
|                            | ($130.00 / Month)         | ($0.00 / Month - FREE)       |
|  Document & Receipt Storage| AWS S3 Standard           | Self-Hosted MinIO on your    |
|                            | ($25.00 / Month)          | 1TB Server ($0.00 FREE)      |
|  Push Notifications        | Third-party SMS gateways  | Firebase Cloud Messaging     |
|                            | ($0.05 per SMS)           | (100% Free & Unlimited)      |
|  WhatsApp Notifications    | Official WhatsApp API     | Self-Hosted Evolution API    |
|                            | ($0.0075 per message)     | ($0.00 / Month - FREE)       |
|  Static IP / Domain Routing| Commercial ISP Static IP  | Cloudflare Zero Trust Tunnel |
|                            | ($20.00 / Month)          | (100% Free & Secure)         |
+----------------------------+---------------------------+------------------------------+
|  TOTAL MONTHLY BILL        | $350 - $800 / MONTH       | EXACTLY $0.00 / MONTH        |
+---------------------------------------------------------------------------------------+
```

**Verdict:** By selecting OpenStreetMap, MapLibre GL, and self-hosting all services on your existing 1 TB machine, **you have ZERO mandatory recurring fees**.

---

## 5. Storage Calculation for 100 Users on Your 1 TB Server

Here is the exact mathematical data footprint for **100 active users**:

### 1. Daily Attendance & Check-In Data
- 100 employees $\times$ 2 check-ins/day (with start/end KM, vehicle #) $\approx$ 200 records/day.
- Each relational row $\approx$ 300 bytes.
- Total Attendance DB size per year: $200 \times 300\text{ bytes} \times 250\text{ work days} \approx \mathbf{15\text{ MB / year}}$.

### 2. Vehicle Photos & Expense Receipts (MinIO Storage)
- Assuming 30 field staff upload 2 photos per day (1 odometer photo + 1 fuel/expense receipt) compressed to 250 KB each:
  $$30\text{ staff} \times 2\text{ photos} \times 250\text{ KB} = 15\text{ MB / day}$$
- Over a 250-day working year: $15\text{ MB} \times 250 \approx \mathbf{3.75\text{ GB / year}}$.
- In 5 years, total photo storage will be less than **20 GB**!

### 3. GPS Telemetry (Live Tracking Breadcrumbs)
- Assuming 20 traveling staff stream GPS pings every 60 seconds over an 8-hour shift:
  $$20\text{ staff} \times 480\text{ pings/day} = 9,600\text{ pings/day}$$
- At 200 bytes per point, daily GPS ingestion $\approx 1.92\text{ MB / day} \approx \mathbf{480\text{ MB / year}}$.
- With automated 90-day rolling partition pruning, active GPS storage never exceeds **2 GB**.

### 1 TB Hard Drive Allocation Summary:
```
  Linux OS & Docker Engine:        40 GB
  PostgreSQL 16 + PostGIS:         50 GB  (Capacity for 100+ years)
  GPS Telemetry (Rolling 90-day):  30 GB
  MinIO (Receipts & Photos):      400 GB  (Capacity for 1.6 MILLION photo receipts)
  Automated Daily Backups:        200 GB  (30 daily + 12 monthly compressed archives)
  Free System Buffer / Swap:      280 GB  (Guarantees zero OS crashes)
  ---------------------------------------------------------------------------------
  TOTAL STORAGE USED / BUDGET:  1,000 GB  (1 TB)
```
**Conclusion:** Your 1 TB hard drive has more than **20x the capacity needed** for 100 users, easily lasting over **10 years without storage upgrades**.

---

## 6. Complete Database Architecture (New Entities Added)

In addition to core organizational and attendance tables, the database is enhanced with dedicated entities for vehicle management, odometer tracking, and expense reimbursements:

```
+---------------------------------------------------------------------------------------------------+
|                           ENHANCED RELATIONAL DATABASE SCHEMA (KEY ENTITIES)                      |
+---------------------------------------------------------------------------------------------------+
|  1. users                    | System login credentials, roles, device hardware tokens            |
|  2. employees                | Staff profile, designated transport mode, default vehicle number   |
|  3. vehicles                 | Vehicle registry: Type (Bike/Car), Reg Number, Insurance, Fitness  |
|  4. attendance_records       | Daily rollup: First IN, Last OUT, total hours, anomaly score       |
|  5. check_in_logs            | Raw punches: Coordinates, Vehicle #, Start/End KM, Odometer Photo  |
|  6. travel_trips             | Field transit legs: Start coords, End coords, GPS KM vs Odometer KM|
|  7. expense_claims           | Expense records: Fuel, Toll, Parking, Food, Amount, Receipt Photo  |
|  8. leave_requests           | Leave applications, substitute teacher assignment, approval status |
|  9. geofences                | PostGIS multi-polygon campus & zone boundaries                     |
|  10. location_telemetry      | Partitioned GPS breadcrumbs with mock-location flags               |
|  11. anti_malpractice_rules  | Dwell dormancy (>2hr), teleportation velocity, mock GPS rules      |
|  12. malpractice_alerts      | Investigation dossiers with telemetry evidence snapshots           |
|  13. daily_plans             | 06:30 AM Morning Operational Plan & period substitution roster     |
|  14. tasks                   | Academic & operational tasks with SLA deadlines                    |
|  15. fee_collections         | Student fee installments, due dates, automated WhatsApp reminder   |
|  16. school_subscriptions    | CBSE/ICSE affiliation renewals, bus fitness, fire safety NOCs      |
+---------------------------------------------------------------------------------------------------+
```

### Critical Table Schemas:

#### `vehicles`
```sql
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id),
    vehicle_type VARCHAR(50) NOT NULL, -- BIKE, CAR, VAN, BUS
    registration_number VARCHAR(50) UNIQUE NOT NULL,
    model_name VARCHAR(100),
    insurance_expiry DATE,
    pollution_expiry DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `check_in_logs` (With KM & Vehicle Capture)
```sql
CREATE TABLE check_in_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_record_id UUID REFERENCES attendance_records(id),
    punch_type VARCHAR(20) NOT NULL, -- IN, OUT
    punch_timestamp TIMESTAMPTZ NOT NULL,
    latitude NUMERIC(10, 8),
    longitude NUMERIC(11, 8),
    is_inside_geofence BOOLEAN DEFAULT TRUE,
    vehicle_number VARCHAR(50),
    odometer_km NUMERIC(10, 2),
    odometer_photo_url VARCHAR(500),
    is_mocked BOOLEAN DEFAULT FALSE,
    device_fingerprint VARCHAR(255)
);
```

#### `expense_claims` (Integrated Expense Tracker)
```sql
CREATE TABLE expense_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id),
    claim_date DATE NOT NULL,
    category VARCHAR(50) NOT NULL, -- FUEL, TOLL, PARKING, TRAVEL_KM, FOOD, MISC
    amount NUMERIC(10, 2) NOT NULL,
    calculated_km NUMERIC(10, 2), -- If travel KM claim
    per_km_rate NUMERIC(6, 2),    -- e.g. Rs. 4/km for bike, Rs. 10/km for car
    receipt_photo_url VARCHAR(500),
    description TEXT,
    approval_status VARCHAR(50) DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED
    approved_by_id UUID REFERENCES employees(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 7. Step-by-Step Implementation Roadmap

```
+---------------------------------------------------------------------------------------------------+
|                                6-WEEK RAPID LAUNCH ROADMAP                                        |
+---------------------------------------------------------------------------------------------------+
|  Week 1: Server Setup & Core Database                                                             |
|  - Initialize Ubuntu server, Docker, PostgreSQL 16 + PostGIS, Redis 7, MinIO on 1TB drive.        |
|  - Execute database DDL migrations with vehicle, expense, and telemetry schemas.                  |
|                                                                                                   |
|  Week 2: Backend API & Anti-Malpractice Engine                                                    |
|  - Deploy NestJS REST & WebSocket services.                                                       |
|  - Implement Check-in/out API with vehicle registration, odometer KM, and photo receipt upload.  |
|  - Implement anti-malpractice rules (Mock GPS rejection, 2-hour stationary dwell alert).          |
|                                                                                                   |
|  Week 3: Flutter Mobile App Development                                                           |
|  - Build mobile interface: One-tap Check-In, Vehicle Number & KM entry, camera photo capture.     |
|  - Background GPS telemetry with battery-efficient adaptive pings (walking vs driving).          |
|  - Expense claim submission screen with instant receipt uploads.                                  |
|                                                                                                   |
|  Week 4: AI Morning Planner & Free Notification Gateway                                           |
|  - 06:30 AM autonomous teacher substitution and field schedule generation engine.                 |
|  - Deploy Evolution API container for zero-cost WhatsApp alerts (fee reminders & substitutions).  |
|                                                                                                   |
|  Week 5: Web Management Dashboard & Live Map                                                      |
|  - Next.js 14 Web Portal: Live MapLibre GL map showing staff and vehicle locations.               |
|  - Expense reimbursement review & approval queue.                                                 |
|  - Attendance regularization and investigation dossiers for flagged malpractice.                  |
|                                                                                                   |
|  Week 6: Testing, Staff Pilot & Go-Live                                                           |
|  - Deploy Cloudflare Zero Trust Tunnel for secure remote mobile access without a static IP.       |
|  - Distribute Flutter Android APK to pilot staff (100 users).                                     |
|  - Production launch on 1TB server at $0/month recurring cost!                                    |
+---------------------------------------------------------------------------------------------------+
```

---

## 8. Summary of Outcomes & Value Delivered

1. **Complete All-in-One Solution:** Combines attendance, vehicle KM capture, expense tracking, live location, and daily school operational planning into a single platform.
2. **Replaces Multiple Paid Subscriptions:** Eliminates the need for separate subscriptions to Zoho People, Zoho Expense, and Google Maps API, saving over **$5,000 to $12,000 annually**.
3. **100% Data Sovereignty:** All student records, employee GPS breadcrumbs, and expense receipts remain securely stored on your own 1 TB physical server.
4. **Verifiable Accountability:** Eliminates attendance fraud and inflated fuel claims through GPS cross-validation and odometer photo verification.
