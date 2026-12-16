# Techno Workforce (Field Sales Edition) – Version 1.0 Production Blueprint
## Zero-Cost ($0.00) Self-Hosted Field Sales & Workforce Management Platform

---

**Project Title:** Techno Workforce – Smart Field Sales, Live Tracking & Expense Platform (v1.0)  
**Target Users:** 100 Field Sales Executives & Back-Office Administrators (No Teachers, No Students)  
**Recurring Software / Cloud Cost:** **$0.00 / Month (100% Free & Open-Source)**  
**Infrastructure Model:** Dedicated On-Premise / Private Physical Server (Local Disk File Vault & Relational Database)  
**Third-Party Map Cost:** **$0.00 / Month (OpenStreetMap + MapLibre GL; Zero Google Maps Fees)**  
**Delivery Timeline:** **6 to 8 Weeks (1.5 to 2 Months to Version 1.0 Launch)**  
**Formats Delivered:** Markdown (`.md`), Microsoft Word (`.docx`), and Adobe PDF (`.pdf`)  

---

## 1. Project Summary: Dedicated Field Sales & Admin Platform

### 1.1 Field Sales Focus (Zero Educational Elements)
This platform is engineered exclusively for a commercial **Field Sales & Executive Workforce (100 people)** and **Company Management / Administrators**. All school-specific concepts (students, teachers, classrooms, substitution timetables, academic periods) are completely removed.

### 1.2 Core Day-in-the-Life Workflow for a Sales Executive
1. **Morning Check-In with Vehicle & Odometer:**
   * Executive opens the mobile app outside home/office.
   * Selects transport mode: **Bike** or **Car**.
   * Inputs vehicle registration number (e.g. `MH-12-AB-1234`).
   * Inputs starting odometer KM and snaps a photo of the vehicle dashboard meter.
   * Mobile app captures GPS coordinates and begins the work shift.
2. **Field Client Visits & Live Tracking:**
   * Executive visits prospective clients, retail stores, or client offices.
   * Executive logs each visit: Selects client name, outcome note, and payment/order collected.
   * App streams background GPS breadcrumbs to the server, displaying their real-time location and route on the admin live map.
3. **Anti-Malpractice & Cheating Prevention:**
   * **Mock Location Blocker:** Detects and immediately blocks Android "Fake GPS" apps.
   * **2-Hour Inactivity / Dwell Alert:** If a sales executive stays stationary in the same location (e.g. at home or a cafe) for **more than 2 hours** during working hours without a logged client meeting, an automated alert is sent to the sales manager.
   * **Speed Teleportation Check:** Flags impossible travel speeds ($> 120\text{ km/h}$) as suspicious.
4. **Expense Claims & Fuel Reimbursement:**
   * Executive submits travel expenses directly from the app (Fuel, Tolls, Parking, Client Lunch).
   * Snaps receipt photos, which are saved directly to the server's local storage partition (no cloud S3 fees).
   * App automatically calculates fuel allowance based on approved KM (e.g. Rs. 4.00/km for bike, Rs. 9.50/km for car).
5. **Evening Check-Out & Travel Reconciliation:**
   * Executive logs ending odometer KM and snaps closing meter photo.
   * System verifies odometer KM against actual GPS distance traveled, highlighting any discrepancy for admin approval.
6. **Admin & Manager Web Portal:**
   * Live interactive map of all sales executives on the road.
   * Client payment collection reminders & renewal tracking for corporate client contracts.
   * One-click approval for expense claims and attendance regularizations.
   * Monthly analytical sales performance and travel reimbursement reports.

---

## 2. In-Depth Zoho People & Zoho Expense Analysis for Sales Teams

```
+---------------------------------------------------------------------------------------------------+
|               ZOHO ECOSYSTEM (Corporate SaaS)  vs.  TECHNO WORKFORCE (Zero-Cost Field App)        |
+---------------------------------------------------------------------------------------------------+
|  1. Vehicle & Odometer KM | Requires separate paid Zoho Expense  -> Native Bike/Car registration #|
|                           | ($3-$5/user/mo); no photo meter proof   Start/End KM + Meter photo    |
|  2. Expense Reimbursements| Separate paid Zoho Expense add-on   -> Built-in Expense Tracker with  |
|                           | ($300-$500/month for 100 users)         receipt upload & per-KM rates |
|  3. Map & Live Tracking   | Limited breadcrumbs; relies on      -> Live vector map via Open-     |
|                           | third-party Google Maps ($$$ API)       StreetMap / MapLibre ($0 Free)|
|  4. Anti-Malpractice      | Basic IP restrictions; easily        -> Heuristic Engine (Mock GPS,   |
|                           | bypassed by fake GPS apps               2-hr dwell alert, jump checks)|
|  5. File / Photo Storage  | Charges per GB for cloud storage    -> Local Server Disk Storage ($0) |
|  6. Monthly Cost (100)    | $450 to $1,000 EVERY MONTH           -> EXACTLY $0.00 / MONTH (FREE!)  |
+---------------------------------------------------------------------------------------------------+
```

---

## 3. Complete End-to-End System Architecture

```
+---------------------------------------------------------------------------------------------------+
|                            TECHNO WORKFORCE - FULL SYSTEM ARCHITECTURE                            |
+---------------------------------------------------------------------------------------------------+
|                                       PRESENTATION TIER                                           |
|  +-------------------------------------+   +---------------------------------------------------+  |
|  |     Next.js 14 Web Command Center   |   |             Flutter Mobile Client App             |  |
|  |     (Sales Managers, Admins, HR)    |   |           (100 Field Sales Executives)            |  |
|  |     - Live OpenStreetMap Dashboard  |   |           - Check-in/out with Vehicle & KM        |  |
|  |     - Expense Approval Queue        |   |           - Meter & Receipt Camera Scanner        |  |
|  |     - 2-Hr Inactivity Alert Monitor |   |           - Background Adaptive GPS Telemetry     |  |
|  |     - Contract Renewals & Dues      |   |           - Client Meeting & Order Logger         |  |
|  +-------------------------------------+   +---------------------------------------------------+  |
+---------------------------------------------------------------------------------------------------+
|                                 GATEWAY & SECURE REMOTE ACCESS                                    |
|  +---------------------------------------------------------------------------------------------+  |
|  |  Cloudflare Zero Trust Free Tunnel (cloudflared) + Nginx Reverse Proxy                      |  |
|  |  - Free Auto-Renewing SSL (Let's Encrypt)       - No Static IP or Port Forwarding Required  |  |
|  |  - Enterprise DDoS Shield & Rate Limiting       - WebSocket & REST API Routing              |  |
|  +---------------------------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------------------------+
|                                     APPLICATION SERVICES (NestJS)                                 |
|  +--------------------+  +--------------------+  +--------------------+  +---------------------+  |
|  |  Auth & Device     |  |  Attendance & Shift|  |  Live Telemetry &  |  |  Expense & Fuel     |  |
|  |  Binding Service   |  |  Tracking Engine   |  |  Geofence Engine   |  |  Reimbursement Serv |  |
|  +--------------------+  +--------------------+  +--------------------+  +---------------------+  |
|  +--------------------+  +--------------------+  +--------------------+  +---------------------+  |
|  |  Anti-Malpractice  |  |  Client Visits &   |  |  Notification Hub  |  |  Contract Renewals  |  |
|  |  Anomaly Detector  |  |  Meeting Logger    |  |  (FCM & WhatsApp)  |  |  & Payment Dues Hub |  |
|  +--------------------+  +--------------------+  +--------------------+  +---------------------+  |
+---------------------------------------------------------------------------------------------------+
|                                DATA PERSISTENCE & LOCAL STORAGE TIER                              |
|  +-----------------------------+  +-------------------------------+  +-------------------------+  |
|  |  PostgreSQL 16 + PostGIS   |  |        Redis 7 In-Memory      |  |  Local Server Drive     |  |
|  |  - Relational Core Data     |  |  - Live Sub-second GPS Cache  |  |  (/data/uploads/)       |  |
|  |  - Partitioned Telemetry    |  |  - Background Job Queue       |  |  - Meter Dashboard Snaps|  |
|  |  - Cadastral Spatial Bounds |  |  - Realtime WebSocket Streams |  |  - Fuel & Expense Bills |  |
|  +-----------------------------+  +-------------------------------+  +-------------------------+  |
+---------------------------------------------------------------------------------------------------+
```

### Architectural Highlights:
1. **Frontend Architecture:**
   * **Mobile Client:** **Flutter 3.x (Dart)**. Single unified codebase compiling natively to Android APK and iOS. Manages native camera hardware, motion activity recognition, background geolocation, and offline SQLite synchronization.
   * **Web Management Portal:** **Next.js 14+ / TypeScript / Tailwind CSS**. Server-rendered dashboard rendering responsive vector maps using MapLibre GL.
2. **Backend Services:**
   * **NestJS / Node.js 20 LTS:** Enterprise-grade modular framework handling REST endpoints, JWT authentication with device hardware binding, and WebSocket live coordinate broadcasting.
3. **Database & Cache:**
   * **PostgreSQL 16 + PostGIS:** ACID compliance for attendance records, vehicle odometer readings, expense ledgers, and spatial geospatial queries (`ST_Contains`).
   * **Redis 7 + BullMQ:** In-memory geospatial coordinate buffering (`GEOADD`) preventing disk write thrashing; manages background notification dispatch.
4. **Zero-Cloud Local Storage:**
   * **Local Server Storage (`/data/uploads/`):** All meter photos and expense receipts are stored directly on the server's local physical disk volume, eliminating AWS S3 storage bills.
5. **Secure Remote Access Without Paid Static IP:**
   * **Cloudflare Zero Trust Free Tunnel (`cloudflared`):** Securely exposes the on-premise server to `https://sales.yourcompany.com` with free SSL and enterprise DDoS mitigation with zero router port forwarding.

---

## 4. Comprehensive Storage Architecture & Sizing Report

### 4.1 Exact Annual Storage Calculation for 100 Sales People
Here is the mathematical data consumption for **100 sales people** over **1 full year (250 working days)**:

```
+----------------------------------------------------------------------------------------------------+
|                         ANNUAL STORAGE BREAKDOWN FOR 100 SALES PEOPLE                              |
+----------------------------------------------------------------------------------------------------+
|  DATA CATEGORY          | DAILY USAGE PER PERSON         | TOTAL FOR 100 PEOPLE (1 YEAR - 250 DAYS)|
+-------------------------+--------------------------------+-----------------------------------------+
|  1. Photos (Meter/Bills)| 3 photos/day (200 KB each)     | 100 x 3 x 200 KB x 250 = 15,000 MB      |
|     (Start KM, End KM,  | = 600 KB / day / person        | = 15.0 GB / year                        |
|      Expense Receipts)  |                                | (Stored directly on local server disk)  |
+-------------------------+--------------------------------+-----------------------------------------+
|  2. Live GPS Telemetry  | 1 ping / minute over 8 hours   | 100 x 480 pings x 200 bytes x 250 days  |
|     (Breadcrumbs)       | = 480 pings / day              | = 2.4 GB / year (unpruned)              |
|                         | = ~96 KB / day / person        | With 90-day rolling cleanup: max 0.6 GB |
+-------------------------+--------------------------------+-----------------------------------------+
|  3. Database Text Data  | Check-in/out, KM numbers,      | 100 x 2 check-ins x 300 bytes x 250 days|
|     (PostgreSQL Tables) | client meeting notes, expenses | = ~15 MB / year (negligible!)           |
+-------------------------+--------------------------------+-----------------------------------------+
|  4. Database Backups    | 1 compressed daily dump        | 30 daily rolling backups + 12 monthly   |
|     (Compressed zstd)   | (~50 MB compressed)            | = ~3.0 GB total rolling backup space    |
+-------------------------+--------------------------------+-----------------------------------------+
|  TOTAL ANNUAL STORAGE   |                                | ~18.6 GB to 21.0 GB / YEAR              |
+----------------------------------------------------------------------------------------------------+
```

### 4.2 Multi-Year Storage Growth Projection
```
  Year 1 Total Storage:    ~20 GB
  Year 2 Total Storage:    ~40 GB
  Year 3 Total Storage:    ~60 GB
  Year 5 Total Storage:   ~100 GB
  Year 10 Total Storage:  ~200 GB
```

### 4.3 System Drive Partitioning & Quota Architecture
To ensure the server operates with blistering speed and never experiences disk exhaustion, storage is partitioned with automated retention quotas:

```
+---------------------------------------------------------------------------------------------------+
|                         SERVER STORAGE PARTITIONING & RETENTION ARCHITECTURE                      |
+---------------------------------------------------------------------------------------------------+
|  STORAGE PARTITION / MOUNT     | ALLOCATED QUOTA| OPERATIONAL FUNCTION & RETENTION RULES          |
+--------------------------------+----------------+-------------------------------------------------+
|  1. Linux OS & System Binaries | 40 GB          | Ubuntu LTS OS, Docker engines, operational logs.|
|  2. PostgreSQL 16 + PostGIS DB | 60 GB          | Capacity for over 100+ years of text records.   |
|  3. GPS Telemetry (Rolling)    | 40 GB          | Rolling 90-day partitions with auto-pruning.    |
|  4. Local Photo Vault (/uploads| 500 GB         | Capacity for over 2.5 MILLION meter & receipts. |
|  5. Automated Rolling Backups  | 200 GB         | Nightly compressed dumps (30 daily + 12 monthly)|
|  6. Free Headroom & System Swap| 160 GB         | Safety buffer preventing server out-of-memory.  |
+--------------------------------+----------------+-------------------------------------------------+
|  TOTAL STORAGE BUDGET          | 1,000 GB       | Fully Accounted & Protected Against Disk Bloat  |
+---------------------------------------------------------------------------------------------------+
```

---

## 5. Financial Report: How Much Do We Need to Spend?

### 5.1 Recurring Monthly Software & Cloud Costs: $0.00 / Month
Because all services run on your dedicated physical server using local disk storage (no AWS S3) and OpenStreetMap (no Google Maps API fees), your ongoing operating expense is **EXACTLY $0.00 / month**:

```
+---------------------------------------------------------------------------------------+
|                       MONTHLY EXPENSE COMPARISON (100 SALES USERS)                    |
+---------------------------------------------------------------------------------------+
|  EXPENSE CATEGORY          | COMMERCIAL SAAS / CLOUD COST | TECHNO WORKFORCE (SELF-HOSTED)|
+----------------------------+------------------------------+---------------------------+
|  Server / Compute Hosting  | AWS EC2: $130 / month        | YOUR PHYSICAL SERVER: $0  |
|  Database Cloud Hosting    | AWS RDS Postgres: $180 / mo  | PostgreSQL in Docker: $0  |
|  Photo & Receipt Storage   | AWS S3 Cloud: $25 / month    | Local Server Hard Drive: $0|
|  Mapping & GPS Display     | Google Maps API: $120 / mo   | OpenStreetMap / OSM:  $0  |
|  Expense Tracking Addon    | Zoho Expense: $300 / mo      | Built-in Expense App: $0  |
|  Sales Attendance Software | Zoho People: $150 / mo       | Techno Workforce App: $0  |
|  Push Notifications        | Paid SMS Gateways: $30 / mo  | Firebase FCM:         $0  |
|  Static IP / Secure Routing| Commercial ISP Static IP: $20| Cloudflare Zero Tunnel:$0 |
+----------------------------+------------------------------+---------------------------+
|  TOTAL RECURRING EXPENSE   | $1,035 / MONTH ($12,420/yr)  | EXACTLY $0.00 / MONTH     |
+---------------------------------------------------------------------------------------+
```

### 5.2 Optional One-Time Costs (Non-Mandatory):
* **Google Play Store Account (One-Time):** **$25.00** (Only if you wish to list the app on Play Store. Direct APK distribution to your 100 sales reps is 100% free).
* **Apple Developer Program (Optional):** **$99.00 / year** (Only if you have iPhone users who must install via the Apple App Store).
* **Company Web Domain:** **~$10.00 / year** (Free if you already own a company domain).

---

## 6. Project Timeline: 6 to 8 Weeks (1.5 to 2 Months) to Version 1.0

```
+---------------------------------------------------------------------------------------------------+
|                        6 TO 8 WEEKS (1.5 TO 2 MONTHS) VERSION 1.0 ROADMAP                         |
+---------------------------------------------------------------------------------------------------+
|  PHASE 1 (Weeks 1-2): Server Setup, Local Storage & Core Database                                 |
|  - Setup Docker, PostgreSQL 16 + PostGIS, Redis 7 on physical server.                             |
|  - Configure local directory `/data/uploads/` for direct photo storage (bypassing S3).            |
|  - Execute database migrations: users, employees, vehicles, check_in_logs, expense_claims.        |
|  - Milestone: Server & Database online.                                                           |
|                                                                                                   |
|  PHASE 2 (Weeks 3-4): Backend API, Anti-Malpractice & Expense Engine                              |
|  - Build check-in/out endpoints with bike/car number, start/end KM, and photo upload.             |
|  - Implement anti-malpractice rules: Mock GPS blocker, 2-hour stationary dwell detector.          |
|  - Build expense claim endpoints with automated per-KM fuel reimbursement calculation.            |
|  - Milestone: Backend APIs tested and verified.                                                   |
|                                                                                                   |
|  PHASE 3 (Weeks 5-6): Flutter Mobile Application Development                                      |
|  - Mobile UI: Clock-in with vehicle mode, odometer photo snap, live GPS breadcrumbs.              |
|  - Client visit check-in (log client name, meeting notes, payment collected).                     |
|  - Expense submission screen with camera receipt upload.                                          |
|  - Milestone: Mobile App APK installed and working on Android test devices.                       |
|                                                                                                   |
|  PHASE 4 (Weeks 7-8): Web Dashboard, Live Map & Production Go-Live                                |
|  - Next.js 14 Admin Portal: Live OpenStreetMap view of 100 reps, expense approval queue.          |
|  - Configure free Cloudflare Tunnel for secure remote mobile connectivity.                        |
|  - Full rollout of Version 1.0 to 100 sales staff.                                                |
+---------------------------------------------------------------------------------------------------+
```

---

## 7. Deliverable Documentation Files in Your Workspace

All requested documentation formats have been updated and generated:

1. [**`TECHNO_WORKFORCE_V1_COMPLETE_REPORT.pdf`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.pdf) *(also in [`docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.pdf`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.pdf))*  
   High-resolution executive Adobe PDF with system architecture, 100-user annual storage math, timeline roadmap, and financial tables.
2. [**`TECHNO_WORKFORCE_V1_COMPLETE_REPORT.docx`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.docx) *(also in [`docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.docx`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.docx))*  
   Professional Word document with custom typography, navy/slate styling, system architecture block, and storage calculation tables ready for management review.
3. [**`TECHNO_WORKFORCE_V1_COMPLETE_REPORT.md`**](file:///e:/Techno%20School/Techno%20School%20Attendance/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.md) *(also in [`docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.md`](file:///e:/Techno%20School/Techno%20School%20Attendance/docs/TECHNO_WORKFORCE_V1_COMPLETE_REPORT.md))*  
   Exhaustive Markdown blueprint with technical data models, annual storage calculations, and competitor analysis.
