# TECHNO SCHOOL – Complete Project Blueprint, Timeline & Zero-Cost Financial Report
## Mobile & Web Workforce Platform (App Edition for 100 Users)

---

**Project Title:** Techno School – Smart Workforce, Attendance, Vehicle KM & Operations Platform  
**Target Organization:** Educational Institutions & Field Workforce Organizations (Up to 100 Active Users)  
**Hardware Infrastructure:** Existing 1 TB On-Premise Physical Server  
**Software License / SaaS Cost:** **$0.00 / Month (100% Free & Open-Source)**  
**Third-Party Map Cost:** **$0.00 / Month (OpenStreetMap + MapLibre GL; Zero Google Maps Fees)**  
**Delivery Timeline:** **6 Weeks (Phase 1 through Phase 6)**  
**Formats Generated:** Markdown (`.md`), Word Document (`.docx`), and Adobe PDF (`.pdf`)  

---

## 1. Executive Summary & Project Introduction

### 1.1 Project Vision
**Techno School** is a unified, intelligent mobile and web workforce platform that bridges the operational gap left by generic corporate HR platforms like **Zoho People**. Engineered specifically for schools and organizations managing mobile field staff, school transit drivers, and academic faculty, it unifies attendance, vehicle travel tracking, live location mapping, automated morning planning, and expense reimbursements into one single application.

### 1.2 Core Capabilities at a Glance
1. **Vehicle & KM Capture at Check-in / Check-out:** Staff select their transport mode (Bike, Car, Van, Walking), input their vehicle registration number, and record starting and ending odometer (KM) readings with photo verification.
2. **Integrated Travel & Expense Reimbursement Tracker:** Staff submit fuel, transit, and incidental expense claims with photo receipts directly inside the mobile app, with automated per-KM reimbursement calculations (e.g., Rs. 4/km for bikes, Rs. 10/km for cars).
3. **100% Free Live Tracking (Zero Google Maps Fees):** High-resolution interactive maps and real-time breadcrumbs powered by **OpenStreetMap (OSM) & MapLibre GL**, completely eliminating expensive Google Maps Platform API billing.
4. **Anti-Malpractice Telemetry Engine:** Detects Android mock location (Fake GPS) apps and alerts supervisors if an employee remains stationary in the same location for **more than 2 hours** without an active assignment, or if an impossible speed jump is detected.
5. **AI Daily School Operational Planner (06:30 AM):** Autonomous constraint solver generating substitute teacher rosters, assembly duty assignments, and field visit itineraries every morning before the first school bell rings.
6. **Automated Reminders & Statutory Tracking:** Automated, free WhatsApp messages and Firebase push notifications for overdue student fee collections, task SLAs, and 90/60/30-day statutory school affiliation/RTO fitness renewals.

---

## 2. Competitive Analysis: Zoho People vs. Techno School

```
+---------------------------------------------------------------------------------------------------+
|               ZOHO PEOPLE (Generic Enterprise HR)  vs.  TECHNO SCHOOL (Mobile Field & School App) |
+---------------------------------------------------------------------------------------------------+
|  1. Vehicle & KM Tracking | None. Requires separate integration  -> Native Bike/Car registration #|
|                           | with Zoho Expense ($$$ per user)        Start/End KM & odometer photo|
|  2. Expense Reimbursements| Separate paid Zoho Expense add-on   -> Built-in Expense Tracker with  |
|                           | ($3-$5/user/month)                      receipt upload & per-KM rates |
|  3. Map & Live Tracking   | Limited breadcrumbs; relies on      -> Live vector map via Open-     |
|                           | third-party Google Maps ($$$ API)       StreetMap / MapLibre ($0 Free)|
|  4. Anti-Malpractice      | Basic IP restrictions; easily        -> Heuristic Engine (Mock GPS,   |
|                           | bypassed by fake GPS apps               2-hr dwell alert, jump checks)|
|  5. Operational Planning  | None; strictly manual timesheets     -> AI Daily Morning Planner      |
|                           |                                         (Automated 06:30 AM schedule) |
|  6. Payment & Renewals    | Corporate CRM integration required   -> Built-in Student Fee Reminders|
|                           |                                         & Statutory Renewal Tracking  |
|  7. Monthly Cost (100)    | $150 to $500 EVERY MONTH             -> EXACTLY $0.00 / MONTH (FREE!)  |
+---------------------------------------------------------------------------------------------------+
```

---

## 3. Recommended Technology Stack

Every component in the architecture is enterprise-grade, production-proven, and 100% open-source:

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

1. **Mobile Application (Staff & Field App):** **Flutter 3.x (Dart)**  
   * Compiles natively to both Android APK and iOS.
   * Native device camera integration for odometer and expense receipt photo uploads.
   * High-accuracy background GPS telemetry with battery-efficient motion detection.
   * Offline SQLite caching with automatic synchronization upon reconnection.
2. **Web Management Portal (Admin & Leadership):** **Next.js 14+ / TypeScript / Tailwind CSS**  
   * Responsive desktop and tablet dashboard for Trustees, Principals, and HR Officers.
   * High-performance vector mapping with MapLibre GL for real-time staff/fleet tracking.
3. **Backend API & Real-Time Gateway:** **NestJS / Node.js 20 LTS**  
   * Modular TypeScript architecture with strict dependency injection.
   * WebSocket gateways (Socket.IO) for sub-second live map coordinate streaming.
4. **Primary Database & Spatial Engine:** **PostgreSQL 16 with PostGIS**  
   * Relational ACID integrity for attendance, vehicle travel legs, and expense claims.
   * PostGIS spatial engine computing multi-polygon cadastral geofences (`ST_Contains`, `ST_DWithin`).
5. **In-Memory Cache & Job Queue:** **Redis 7 + BullMQ**  
   * Keeps live GPS coordinates in memory (`GEOADD`) so the 1TB hard drive is never overloaded.
   * Handles asynchronous background job queues for notifications and the 06:30 AM planner.
6. **Object & Media Storage:** **MinIO (Self-Hosted S3 Replacement)**  
   * Stores employee documents, photo receipts, and odometer photos directly on your 1 TB drive.
7. **Mapping & Routing:** **OpenStreetMap (OSM) & MapLibre GL**  
   * Vector map tile rendering and reverse geocoding with **$0 Google Maps API costs**.
8. **Automated Messaging:**  
   * **Push Notifications:** **Google Firebase Cloud Messaging (FCM)** (100% Free with unlimited volume).
   * **WhatsApp Messaging:** **Self-Hosted Evolution API / WPPConnect** (Free WhatsApp gateway connected to school phone number).
9. **Secure Remote Access:** **Cloudflare Zero Trust Free Tunnel (`cloudflared`)**  
   * Securely exposes the server to `https://attendance.yourschool.com` with free SSL and DDoS mitigation without port forwarding or a static IP.

---

## 4. Financial Report & Total Expenses: How Much Do We Need to Spend?

### 4.1 Recurring Software & Cloud Costs: $0.00 / Month
Because you already possess a physical server with **1 TB of storage**, you have **ZERO mandatory monthly cloud or licensing costs**:

```
+---------------------------------------------------------------------------------------+
|                       RECURRING MONTHLY EXPENSE BREAKDOWN (100 USERS)                 |
+---------------------------------------------------------------------------------------+
|  EXPENSE CATEGORY          | COMMERCIAL CLOUD / ZOHO COST | TECHNO SCHOOL ON YOUR 1TB |
+----------------------------+------------------------------+---------------------------+
|  Server Hosting / Compute  | AWS EC2 / ECS: $130 / month  | YOUR EXISTING SERVER: $0  |
|  Database Hosting          | AWS RDS Postgres: $180 / mo  | PostgreSQL in Docker: $0  |
|  Mapping & Geocoding       | Google Maps API: $120 / mo   | OpenStreetMap / OSM:  $0  |
|  Document & Receipt Storage| AWS S3 Vault: $25 / mo       | Local MinIO Storage:  $0  |
|  Expense Tracking Addon    | Zoho Expense: $300 / mo      | Built-in Expense App: $0  |
|  HR & Attendance Software  | Zoho People: $150 / mo       | Techno School App:    $0  |
|  Push Notifications        | Paid SMS Gateways: $30 / mo  | Firebase FCM:         $0  |
|  WhatsApp Automation       | WhatsApp API: $80 / mo       | Self-Hosted Gateway:  $0  |
|  Static IP / Routing       | ISP Static IP: $20 / mo      | Cloudflare Tunnel:    $0  |
+----------------------------+------------------------------+---------------------------+
|  TOTAL RECURRING MONTHLY   | $1,035 / MONTH               | EXACTLY $0.00 / MONTH     |
|  TOTAL ANNUAL COST         | $12,420 / YEAR               | EXACTLY $0.00 / YEAR      |
+---------------------------------------------------------------------------------------+
```

### 4.2 One-Time Setup Costs (Optional / Minimal)
1. **Google Play Console Developer Account (One-Time):** **$25.00 (approx. ₹2,100)**  
   * Required only if you want to publish the Android APK publicly on the Google Play Store.  
   * *Free Alternative:* Distribute the APK directly to your 100 staff members via direct download or local school portal (Cost: **$0.00**).
2. **Apple Developer Program (Optional):** **$99.00 / year**  
   * Required only if you have iOS iPhone users who need to download the app from the Apple App Store.
3. **School Domain Name:** **~$10.00 / year (approx. ₹800/yr)**  
   * If the school already has an active website domain (e.g. `technoschool.edu` or `yourschool.com`), this is **$0.00**!

---

## 5. Storage Calculation for 100 Users on Your 1 TB Server

Here is the exact data math demonstrating that your **1 TB hard drive is more than 20 times larger than required**:

1. **Daily Attendance & KM Check-in Logs:**  
   $100\text{ staff} \times 2\text{ punches/day} = 200\text{ rows/day} \times 250\text{ days} \approx \mathbf{15\text{ MB / year}}$.
2. **Odometer Photos & Expense Receipts (MinIO Local Vault):**  
   $30\text{ field staff} \times 2\text{ compressed photos/day (250 KB each)} = 15\text{ MB / day} \approx \mathbf{3.75\text{ GB / year}}$.  
   Over 5 full working years, photo receipts will consume **less than 20 GB**!
3. **Live GPS Telemetry (Rolling 90-Day Retention):**  
   20 traveling staff streaming coordinates every 60 seconds over an 8-hour shift $\approx 9,600\text{ pings/day} \approx \mathbf{1.92\text{ MB / day}}$.  
   With automated 90-day partition pruning, active GPS storage never exceeds **2 GB**.
4. **Total 5-Year Storage Footprint:** **Under 45 GB total** out of your 1,000 GB (1 TB) drive!

### 1 TB Drive Space Partitioning:
```
  Linux OS & Docker Engine:        40 GB
  PostgreSQL 16 + PostGIS DB:      50 GB  (Capacity for 100+ years of attendance)
  GPS Telemetry (Rolling 90-day):  30 GB
  MinIO (Receipts & Photos):      400 GB  (Capacity for 1.6 MILLION photo receipts)
  Automated Local Backups:        200 GB  (30 daily + 12 monthly compressed archives)
  Free System Buffer / Swap:      280 GB  (Safety margin preventing server crashes)
  ---------------------------------------------------------------------------------
  TOTAL STORAGE BUDGET:         1,000 GB  (1 TB)
```

---

## 6. Project Timeline & Delivery Schedule: How Long Will It Take?

The project is structured into an accelerated **6-Week Rapid Launch Schedule**:

```
+---------------------------------------------------------------------------------------------------+
|                                6-WEEK RAPID LAUNCH ROADMAP                                        |
+---------------------------------------------------------------------------------------------------+
|  WEEK 1: Server Setup & Core Database                                                             |
|  - Initialize Ubuntu OS, Docker, PostgreSQL 16 + PostGIS, Redis 7, MinIO on 1TB drive.            |
|  - Execute database DDL migrations with vehicle, expense, and telemetry schemas.                  |
|  - Milestone: Core server infrastructure online.                                                   |
|                                                                                                   |
|  WEEK 2: Backend API & Anti-Malpractice Rules Engine                                              |
|  - Build check-in/out APIs capturing vehicle number, starting/ending KM, and odometer photos.     |
|  - Implement anti-malpractice rules (Mock GPS rejection, 2-hour stationary dwell alert).          |
|  - Milestone: Complete backend REST APIs and WebSocket server verified.                           |
|                                                                                                   |
|  WEEK 3: Flutter Mobile Application Development                                                   |
|  - Build mobile UI: One-tap Check-In, Vehicle Number & KM entry, camera photo capture.             |
|  - Background GPS telemetry with battery-efficient adaptive pings (walking vs driving).          |
|  - Expense claim submission screen with instant receipt uploads.                                  |
|  - Milestone: Mobile App Alpha build running on Android test devices.                             |
|                                                                                                   |
|  WEEK 4: AI Morning Planner & Free WhatsApp Notification Gateway                                  |
|  - 06:30 AM autonomous teacher substitution and field schedule generation engine.                 |
|  - Deploy Evolution API container for zero-cost WhatsApp alerts (fee reminders & substitutions).  |
|  - Milestone: Automated morning planning and WhatsApp alerts operational.                         |
|                                                                                                   |
|  WEEK 5: Web Management Dashboard & Live Map                                                      |
|  - Next.js 14 Web Portal: Live MapLibre GL map showing staff and vehicle locations.               |
|  - Expense reimbursement review & approval queue for supervisors.                                 |
|  - Attendance regularization and investigation dossiers for flagged malpractice.                  |
|  - Milestone: Complete Web Command Center ready for school leadership.                            |
|                                                                                                   |
|  WEEK 6: Testing, Staff Pilot & Production Launch                                                 |
|  - Deploy Cloudflare Zero Trust Tunnel for secure remote mobile access without a static IP.       |
|  - Distribute Flutter Android APK to pilot staff (100 users).                                     |
|  - Production launch on 1TB server at $0/month recurring cost!                                    |
+---------------------------------------------------------------------------------------------------+
```

---

## 7. Deliverable Files in Your Workspace

All requested documentation formats have been generated in your workspace:

1. [**`TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.pdf`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.pdf) *(and in [`docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.pdf`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.pdf))*  
   High-resolution executive Adobe PDF with styled tables, financial breakdown, timeline roadmap, and architecture diagrams.
2. [**`TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.docx`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.docx) *(and in [`docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.docx`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.docx))*  
   Professional Word document with custom typography, navy/slate palette, callout banners, and structured financial tables ready for management review.
3. [**`TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.md`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.md) *(and in [`docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.md`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNOSCHOOL_PROJECT_COMPLETE_REPORT.md))*  
   Exhaustive Markdown blueprint with technical data models, storage formulas, and competitor analysis.
