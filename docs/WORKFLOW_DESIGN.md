# Hospital Management System: Workflow Design

**Roles:** Reception, Nurse, Doctor, Pharmacist, Lab Technician, Admin (one or more users per role)

**Scope assumed:** A mid-size hospital with outpatient (OPD), inpatient, and emergency care. With only six roles, work that larger hospitals split across billing, ward, and other staff is absorbed by these roles as described below. Adjust if your setup differs.

---

## Table of Contents

1. [Role Responsibilities](#1-role-responsibilities)
2. [Permission Matrix](#2-permission-matrix)
3. [Handling Multiple Users per Role](#3-handling-multiple-users-per-role)
4. [Core Workflows](#4-core-workflows)
5. [Lab Workflow in Detail](#5-lab-workflow-in-detail)
6. [Encounter State Model](#6-encounter-state-model)
7. [Cross-Cutting Requirements](#7-cross-cutting-requirements)
8. [Data Model](#8-data-model)
9. [Build Order](#9-build-order)

---

## 1. Role Responsibilities

| Role | Owns |
|---|---|
| **Reception** | Registration, appointments, check-in, bed requests, billing and payments, discharge paperwork |
| **Nurse** | Triage and vitals, nursing notes, inpatient medication administration, ward and bed status, bedside sample collection for inpatients and emergency (optional) |
| **Doctor** | Consultation, diagnosis, orders (tests, prescriptions, admission), lab result review and acknowledgement, discharge order |
| **Pharmacist** | Prescription verification, dispensing, medicine stock |
| **Lab Technician** | OPD sample collection, specimen labelling and tracking, test processing, result entry and verification, critical-value alerts, lab consumables stock |
| **Admin** | User and role management, master data (services, prices, medicines, wards, beds, test catalog, reference ranges), reports, audit logs |

---

## 2. Permission Matrix

**Legend:** C = create, R = read, U = update, X = no access

| Data | Reception | Nurse | Doctor | Pharmacist | Lab Tech | Admin |
|---|---|---|---|---|---|---|
| Patient demographics | C/R/U | R/U | R | R | R (limited: name, age, sex, ID) | R |
| Appointments / queue | C/R/U | R | R | X | X | R |
| Vitals / triage | R | C/R/U | R | X | X | X |
| Clinical notes / diagnosis | X | R; nursing notes C/U | C/R/U | R (limited) | X | X |
| Orders (tests / Rx / admit) | X | R | C/R/U | R | R (lab orders only) | X |
| Lab orders / specimens | X | C/U (bedside collection) | C/R | X | C/R/U | R |
| Lab results | X | R | R | X | C/R/U | R (audit only) |
| Prescriptions | X | R | C/R/U | R/U (dispense) | X | X |
| Medicine stock | X | R | R | C/R/U | X | R |
| Lab consumables stock | X | X | X | X | C/R/U | R |
| Test catalog / reference ranges | X | X | R | X | R | C/R/U |
| Bills / payments | C/R/U | X | R (totals) | X | R (payment status only) | R |
| Users / roles / master data | X | X | X | X | X | C/R/U |

The lab technician sees only lab orders, not the doctor's notes or diagnosis. Clinical context is limited to a "reason for test" field on the order.

---

## 3. Handling Multiple Users per Role

Several receptionists, nurses, doctors, and so on will work at the same time, so the system must support it from the start.

- **Separate users from roles.** A user account can hold one or more roles (many-to-many), so a senior doctor can also have admin rights. Every action is tied to an individual user ID. No shared logins.
- **Shared queues, not personal inboxes.** Work lands in a role queue: reception, nurse triage, doctor, pharmacy, and lab worklist.
- **Claim on pick-up.** When a user opens a task, it locks to them ("Dr. Rao is seeing this patient") and others see it as taken. If they go idle or log out, the lock releases or an admin reassigns it.
- **Optional direct assignment.** Appointments can be booked with a specific doctor, admissions assigned to a specific nurse. Unassigned work falls back to the shared queue.
- **Prevent conflicting edits.** Use record versioning (optimistic locking) so two users can't silently overwrite each other's notes.
- **Audit everything.** Log who, what, when, and which record, including read access to clinical data.
- **Shifts (optional).** Track doctor, nurse, and technician availability by shift so routing only offers on-duty users.
- **Admin safeguards.** Require at least one active admin at all times. Deactivate users rather than delete them so history stays intact.
- **Lab-specific:** claim single specimens or batches of the same test type, allow bench assignment (hematology, biochemistry, microbiology), and let an admin or senior technician release a claimed item when someone goes off shift.

---

## 4. Core Workflows

### A. OPD Visit

1. **Reception:** search for the patient or create a record, then book or check in. The patient enters the nurse queue.
2. **Nurse:** claim the patient, record vitals and complaint, and mark "Ready for doctor".
3. **Doctor:** claim the patient, consult, write notes and diagnosis, then place orders (prescription, lab tests, follow-up, or admission).
4. **Lab Technician** (if tests ordered): see [Section 5](#5-lab-workflow-in-detail).
5. **Pharmacist** (if prescribed): verify against allergies and interactions, dispense, and deduct stock.
6. **Reception:** generate the bill from consultation, tests, and medicines, collect payment, book the follow-up, and close the visit.

### B. Emergency

1. **Reception:** create a quick "unknown patient" record (name optional).
2. **Nurse:** triage with a priority level (e.g. ESI 1-5). Priority overrides queue order.
3. **Doctor:** treats immediately. STAT lab orders jump the lab queue.
4. **Reception:** completes registration details later.
5. Outcome: discharge, admit, or transfer.

**Registration must never block treatment.**

### C. Inpatient Admission

1. **Doctor:** writes the admission order.
2. **Reception:** confirms bed availability, allocates the bed, and completes admission paperwork and deposits.
3. **Nurse:** admits the patient to the ward, does the initial assessment, and marks the bed occupied.
4. **Daily cycle:**
   - Doctor rounds and updates orders.
   - Recurring lab orders (e.g. morning bloods) auto-generate into the lab worklist and the nurse's collection list.
   - Pharmacist dispenses.
   - Nurse administers medications and logs vitals and notes.

### D. Discharge

1. **Doctor:** writes the discharge order and summary. The system blocks "Ready for discharge" if critical lab results are unreviewed.
2. **Pharmacist:** dispenses take-home medicines.
3. **Reception:** finalizes the bill and takes payment.
4. **Nurse:** completes discharge instructions and marks the bed "needs cleaning". The bed then returns to available.
5. **Reception:** schedules the follow-up.

### E. Pharmacy Stock

Pharmacist tracks stock. A low-stock alert triggers a purchase request, admin approves (optional), and stock is received and updated.

### F. Billing

Charges accrue automatically from each order and service. Pre-authorization is requested if required, followed by invoice generation, insurance claim or patient payment, and reconciliation. Lab charges post at order or collection and reverse automatically if cancelled before processing.

### G. Administration

Admin manages users, roles, and master data, and reviews reports (patient volume, bed occupancy, revenue, stock) and audit logs.

---

## 5. Lab Workflow in Detail

**Lab order statuses:**

`Ordered → Payment Cleared (if required) → Sample Collected → Received in Lab → In Progress → Result Entered → Verified/Released → Reviewed by Doctor`

1. **Doctor** places the lab order with a priority (routine, urgent, or STAT) and a reason for the test.
2. **Reception** bills the test. A setting decides whether payment is required before collection (common for OPD) or billed later (inpatient and emergency).
3. **Sample collection:**
   - OPD: the lab technician collects at the lab counter.
   - Inpatient and emergency: the nurse collects at the bedside and marks it "collected", or the lab technician does a ward round. Choose one policy.
4. **Receipt and checking:** the lab technician receives the sample, checks it against the order (patient ID, sample type, label), and assigns a unique specimen/accession ID.
   - **Sample rejection:** if hemolyzed, insufficient, or mislabelled, the technician rejects it with a reason. The doctor and nurse are notified and a recollection is requested, with no extra charge.
5. **Processing and result entry:** the technician runs the test and enters values. The system flags results outside reference ranges (adjusted by age and sex) as low, high, or abnormal.
6. **Verification (maker-checker):** a second or senior technician verifies and releases the result. A user cannot verify their own entry. If only one technician exists, self-verification is allowed but flagged in the audit log.
7. **Release and notification:** the doctor is notified. **Critical values** trigger an urgent alert requiring acknowledgement. If not acknowledged within a set time, it escalates to the nurse in charge or admin.
8. **Doctor review:** the doctor views the result, adds interpretation to the notes, and continues the plan.
9. **Corrections:** a released result is never overwritten. A correction creates a new version with a reason, and the doctor is re-notified.

**Optional: outsourced tests.** Mark tests as external in the catalog. The lab technician records the sample as "sent out", then uploads the external report when it returns, followed by the same review flow.

---

## 6. Encounter State Model

The encounter is the backbone tying all modules together. Each transition is permitted only for its owning role, which enforces the workflow in the system itself.

`Registered → Triaged → In Consultation → Orders Placed → Results Pending → Results Released → Results Reviewed → Admitted / Observation → Ready for Discharge → Billed → Closed`

| State | Moved by |
|---|---|
| Registered / Checked-in | Reception |
| Triaged / Ready for doctor | Nurse |
| In consultation → Orders placed | Doctor |
| Sample collected / Results pending | Lab Technician (or Nurse) |
| Results released | Lab Technician |
| Results reviewed | Doctor |
| Dispensed | Pharmacist |
| Admitted | Reception + Nurse |
| Ready for discharge | Doctor |
| Billed / Paid | Reception |
| Closed | Reception (after all steps complete) |

In OPD, the encounter stays open at *Results Pending* while the patient waits or leaves and returns, until results are reviewed.

---

## 7. Cross-Cutting Requirements

- **Single patient record:** one source of truth with a master patient index (MPI) to prevent duplicate patients.
- **Event-driven design:** for example, "lab result released" notifies the doctor, and "discharge ordered" triggers billing and bed cleaning.
- **Integration (optional):** HL7/FHIR for external labs, imaging, and insurance systems.
- **Security and compliance:** role-based access, audit trail on every access, break-glass emergency access, and encryption. Comply with GDPR or HIPAA depending on your region.
- **Downtime procedures:** read-only offline records and paper forms with later back-entry.
- **Reporting:** bed occupancy, wait times, lab turnaround time, revenue cycle, and stock levels.

---

## 8. Data Model

**Access and audit**
`users`, `roles`, `user_roles`, `audit_log`

**Patient and encounter**
`patients`, `encounters` (state, assigned user), `appointments`, `vitals`, `clinical_notes`

**Orders and pharmacy**
`orders` (type: test, Rx, admit), `prescriptions`, `dispense_records`, `medicines`, `stock_movements`

**Lab**
- `lab_tests` (name, code, sample type, price, turnaround time, external flag)
- `lab_reference_ranges` (by test, age, sex)
- `lab_orders` (order, test, priority, status, reason)
- `specimens` (accession ID, collected by/at, received by, rejection reason)
- `lab_results` (value, unit, flag, entered by, verified by, version, released at)
- `critical_alerts` (result, notified user, acknowledged by/at, escalated)
- `lab_inventory`, `lab_stock_movements`

**Wards and billing**
`wards`, `beds`, `bill_items`, `invoices`, `payments`

---

## 9. Build Order

1. Users, roles, permissions, and audit log
2. Patient registration and appointments
3. Queue, triage, and consultation (OPD flow)
4. Prescriptions and pharmacy
5. Billing
6. Lab: test catalog, orders, specimens, and result entry
7. Lab: verification, critical alerts, and reporting
8. Inpatient, beds, and discharge
9. Emergency flow, reports, and polish
