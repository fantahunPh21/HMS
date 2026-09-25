# Hospital Management System (HMS) — Development & Implementation Guide

Companion to the HMS Business Blueprint and Project Plan — [Hospital Name] Primary Hospital, Ethiopia

## 1. Purpose & How to Use This Guide

This guide translates the Business Blueprint's process design and the Project Plan's 3-month roadmap into concrete build steps for the development team. Read alongside those two documents:

- **Business Blueprint Document** — the *what* and *why*: process flows, master data, naming conventions, and reporting requirements.
- **Project Plan** — the *when*: the 3-phase, 12-week roadmap and success metrics.
- **This guide** — the *how*: technology choices, schema, build order, and rollout mechanics.

## 2. Recommended Technology Stack

Chosen for the operating environment described in the Blueprint: intermittent power/connectivity, modest hardware, and a small in-house team.

| Layer | Technology | Why |
|---|---|---|
| Client (UI) | React + Vite, packaged as a PWA | Runs on the low-spec desktops already in the hospital; installable and offline-capable in any modern browser. |
| Local data layer | IndexedDB via Dexie.js | Every module writes locally first, so registration/OPD/pharmacy/billing keep working through an outage. |
| Backend / API | Node.js + Express (or NestJS) | Lightweight, easy to run on modest on-premise hardware; large talent pool for ongoing support. |
| Central database | PostgreSQL | Free, reliable, strong tooling for backups, reporting queries, and future scaling. |
| Sync layer | Custom REST sync endpoint, timestamp/version based | Pushes queued local changes when connectivity returns; flags true conflicts for manual review instead of silently overwriting. |
| Auth | JWT session + PIN quick-switch | Standard login for setup; fast PIN switching so multiple staff can share one terminal during a shift. |
| Hosting | On-premise server at the hospital | Keeps the system usable without internet; optionally syncs to a regional server for aggregation. |
| HMIS export | Scheduled job → DHIS2-compatible CSV/JSON | Automates the monthly indicator submission described in the Blueprint. |

*This repo's scaffold decisions: Express (not NestJS), TypeScript throughout, Knex for migrations/seeds — see the root `README.md` / plan history for rationale.*

## 3. Prerequisites & Environment Setup

- Node.js (LTS) and npm/pnpm
- PostgreSQL (local install or Docker)
- Git and a shared repository (GitHub/GitLab)
- A code editor (VS Code recommended)

Initial setup sequence:

```bash
git clone <repo-url> hms && cd hms
npm install              # installs client + server deps
cp .env.example .env     # set DB connection, JWT secret
npm run migrate          # creates tables from Section 5
npm run seed             # loads master data (departments, drug list, ICD-10)
npm run dev              # starts API + client in watch mode
```

## 4. Project Structure

```
hms/
  client/       React PWA (Registration, OPD, IPD, Lab, Pharmacy, Billing, Reports)
  server/       Node/Express API, one route module per Blueprint module
  server/sync/  Offline-sync endpoint and conflict-resolution logic
  shared/       Shared types/constants (ID formats, roles, payer categories)
  migrations/   Database schema migrations
  docs/         This guide, the Blueprint, and the Project Plan
```

## 5. Database Schema Overview

Core tables map directly to the Blueprint's Master Data and Naming Conventions sections, so document IDs generated here stay consistent with that document.

| Table | Key Fields |
|---|---|
| patients | MRN (per Blueprint naming `HMS-MRN-YYYY-#####`), name, DOB, sex, kebele/woreda address, phone, payer_category |
| staff | staff_id, name, role, department_id, active |
| departments | department_id, name, type (OPD/Ward/Lab/Pharmacy/Billing) |
| opd_visits | visit_id (`HMS-OPD-...`), patient_id, department_id, vitals, notes, diagnosis_code, created_by |
| admissions | admission_id (`HMS-ADM-...`), patient_id, ward_id, bed_id, admit_date, discharge_date, discharge_summary |
| beds | bed_id, ward_id, status (available/occupied) |
| lab_orders | order_id (`HMS-LAB-...`), visit_id or admission_id, test_type, status, result, flagged |
| prescriptions | rx_id (`HMS-RX-...`), visit_id or admission_id, items (drug, qty, dose), dispensed_by |
| inventory_items | item_id, name, unit, stock_qty, reorder_level, expiry_date |
| referrals | referral_id (`HMS-REF-...`), patient_id, direction (in/out), facility, reason, status |
| invoices | invoice_id (`HMS-INV-...`), patient_id, line_items, payer_category, amount, status |
| hmis_exports | export_id, period, indicator_set, file_path, submitted_by, submitted_at |
| audit_log | log_id, user_id, table_name, record_id, action, timestamp |

## 6. Build Order (mirrors the 12-week roadmap)

### Phase 1 — Weeks 1-4: Registration, OPD, Pharmacy, Billing

1. Set up the project repo, CI, and dev/staging environments; provision the on-premise server.
2. Build the patients, staff, and departments tables; implement MRN generation per the Blueprint's naming series.
3. Build Registration screens: new patient intake, MRN search/dedupe, payer-category capture.
4. Build OPD screens: queue view, vitals entry, consultation notes, ICD-10 diagnosis picker.
5. Build Pharmacy screens: prescription intake, stock lookup, dispense action with automatic stock decrement.
6. Build inventory_items table and low-stock/expiry alerting.
7. Build Billing screens: auto-calculated charges, Cash/CBHI/Fee-Waiver flows, receipt printing.
8. Implement role-based auth (JWT + PIN switch) and the core user roles from the Blueprint.
9. Implement offline-first writes (IndexedDB) and background sync for these four modules.
10. Pilot in one department; run a short parallel paper-based check before wider rollout.

### Phase 2 — Weeks 5-8: Lab, Inpatient/Ward, Referral

11. Build lab_orders table and screens: order entry from OPD/IPD, sample tracking, result entry with reference ranges and critical-value flags.
12. Build admissions and beds tables; ward dashboard showing real-time occupancy.
13. Build Inpatient screens: admission workflow, nursing notes/vitals charting, physician rounds, discharge summary.
14. Build referrals table and screens: structured referral-out summary generation, referral-in intake logging, status tracking.
15. Extend sync layer to handle the higher write volume from ward charting.
16. Pilot Lab, Ward, and Referral modules alongside the already-live Phase 1 modules.

### Phase 3 — Weeks 9-12: Reporting/DHIS2 Export, Basic EMR, Analytics

17. Build the HMIS indicator aggregation job (OPD visits, admissions, maternal/child health, disease surveillance) and DHIS2-compatible export.
18. Build the HMIS Focal Person review/export screen and hmis_exports table for submission history.
19. Extend the patient record into a basic longitudinal view (problem list, medication history) across visits.
20. Build management dashboards: bed occupancy, stockouts, revenue by payer, referral volumes.
21. Full hospital-wide rollout across all modules; decommission the parallel paper process.

*As agreed in the Project Plan, run phases with overlapping workstreams where the team has capacity — for example, starting Phase 2's data model while Phase 1 is in pilot — rather than waiting for each phase to fully close before starting the next.*

## 7. Offline-First & Sync Implementation

Every module in Phase 1 must work with no network connection:

- All writes go to IndexedDB first; the UI never blocks on a network call to save a record.
- A background sync process pushes queued changes to the server whenever connectivity is detected.
- Each record carries a version/timestamp; the sync endpoint applies last-write-wins for routine edits and flags true conflicts (e.g., the same bed assigned twice) for manual review rather than silently discarding data.
- A small sync-status indicator in the UI shows staff whether they're working online or offline, and how many records are queued.

## 8. Security & Role-Based Access

Implement the roles defined in the Blueprint's Enterprise Structure and User Roles sections: Reception, Nurse, Doctor, Lab Technician, Pharmacist, Cashier, HMIS Focal Person, and System Administrator. Each API route and UI screen should check the caller's role before allowing access.

- JWT-based login for initial authentication on each device.
- PIN-based quick switch between staff sharing one terminal within a shift, without a full re-login.
- An audit_log entry on every create/update/delete of a clinical or financial record, per the Blueprint's security requirement.

## 9. Testing & Pilot Rollout

| Activity | What to Check |
|---|---|
| Unit tests | Backend business logic: MRN generation, stock decrement, billing calculation, conflict resolution. |
| Integration tests | API endpoints against a test database, including the offline-sync endpoint. |
| UAT (User Acceptance Testing) | Real staff walk through real scenarios in a staging environment before go-live in each phase. |
| Offline drill | Disconnect the network mid-session and confirm registration/OPD/pharmacy/billing keep working, then sync cleanly once reconnected. |
| Parallel run | Run the module alongside the existing paper process for the first few days of live use in each pilot department. |

## 10. Deployment & Backups

| Item | Guidance |
|---|---|
| Server setup | Provision the on-premise server (PostgreSQL + Node API); configure a UPS/battery backup for it specifically. |
| Automated backups | Nightly local backup plus periodic sync to a central/regional server, per the Blueprint's data-loss mitigation. |
| Release process | Tag releases; apply database migrations before deploying new client/server builds; keep a rollback build available. |
| Monitoring | Basic uptime/error logging on the API server; disk-space alert for the database. |

## 11. Reference

Keep this guide, the Blueprint, and the Project Plan in the same docs folder and update all three together when scope changes — the naming conventions, module list, and phase timeline should never drift apart across the three documents.
