# Pharmacy Module: Purchase, Store, SIV, and Expiry Management

**Scope:** Comprehensive inventory, procurement, multi-store distribution, stock issue voucher (SIV), batch-level tracking, and expiry lifecycle management for the Hospital Management System (HMS).

---

## Table of Contents

1. [Store Structure & Locations](#1-store-structure--locations)
2. [Item Master Data & Attributes](#2-item-master-data--attributes)
3. [Purchase & Procurement Workflow](#3-purchase--procurement-workflow)
4. [Store & Batch-Level Ledger Management](#4-store--batch-level-ledger-management)
5. [Stock Issue Voucher (SIV) & Inter-Store Distribution](#5-stock-issue-voucher-siv--inter-store-distribution)
6. [Expiry Date & Recall Management](#6-expiry-date--recall-management)
7. [Pharmacy Role-Based Access Control](#7-pharmacy-role-based-access-control)
8. [Multi-User Concurrency & Integrity](#8-multi-user-concurrency--integrity)
9. [Database Schema & Data Model](#9-database-schema--data-model)
10. [Key Reports & Analytics](#10-key-reports--analytics)
11. [Implementation & Build Order](#11-implementation--build-order)

---

## 1. Store Structure & Locations

Stock is tracked strictly by **Batch** and by **Location** (Store). Stock moves between locations only through formalized vouchers (GRN, SIV, Transfer, Return), never by direct row modification.

| Location / Store Type | Purpose | Managed By |
|---|---|---|
| **Main Store** | Central warehouse; receives all vendor purchases, holds bulk buffer stock | Pharmacist / Store Manager |
| **OPD Dispensing Counter** | Fulfills outpatient prescriptions | Pharmacist |
| **IPD / Ward Pharmacy** | Fulfills inpatient medication orders and dose carts | Pharmacist |
| **Ward Sub-stores / Floor Stock** | Holds emergency, bedside, and high-turnover floor medicines | Nurse in Charge |
| **Emergency / Crash Cart** | Sealed emergency kits with strict expiry & tamper tracking | Nurse in Charge |
| **Quarantine / Returns Area** | Holds uninspected, recalled, near-expiry, or damaged stock | Pharmacist |

---

## 2. Item Master Data & Attributes

Every pharmacy item maintains rich clinical, operational, and financial metadata:

- **Identification:** Generic name, brand name, item code, dosage form (tablet, syrup, vial, ampoule, suspension, topical), strength (e.g., `500mg`, `250mg/5ml`), and manufacturer.
- **Unit Hierarchy & Conversion Factors:**
  - *Purchase Unit:* Box, carton, pack
  - *Issue Unit:* Strip, bottle, vial
  - *Dispense Unit:* Individual tablet, capsule, ml, dose
  - Conversion ratios: e.g., 1 Box = 10 Strips = 100 Tablets.
- **Inventory Thresholds:** Reorder point, minimum safety level, maximum capacity, and vendor lead time (days).
- **Storage & Environmental Controls:** Room temperature (15–25°C), cold chain (2–8°C), frozen (-20°C), protect from light / humidity.
- **Clinical & Safety Flags:**
  - `Controlled / Narcotic` (Schedule II-V, psychotropic)
  - `High-Alert / Dangerous Medication`
  - `Look-Alike Sound-Alike (LASA)`
  - `Formulary vs Non-Formulary`
- **Shelf-Life Policies:** Minimum accepted remaining shelf life at vendor receipt (e.g., $\ge 75\%$ or $\ge 12$ months).
- **Pricing & Taxation:** Purchase cost price, Maximum Retail Price (MRP) / hospital selling price, VAT/tax category, markup margin.
- **Classification:** ABC analysis (by expenditure value: A=70%, B=20%, C=10%) and VED analysis (by clinical criticality: Vital, Essential, Desirable).

---

## 3. Purchase Workflow

`Reorder Trigger → Purchase Requisition (PR) → Approval → Purchase Order (PO) → Goods Receipt (GRN) → Quality Check → Release to Stock → 3-Way Invoice Match → Payment`

```mermaid
flowchart TD
    A[Stock Drops to Reorder Point] --> B[Generate Purchase Requisition]
    B --> C{Threshold / Drug Type Approval}
    C -->|Approved| D[Generate Purchase Order PO]
    C -->|Rejected| B
    D --> E[Vendor Delivers Goods]
    E --> F[Goods Receipt Note GRN Entry]
    F --> G[Quarantine Store Inspection]
    G -->|Passed QC & Shelf-Life| H[Release to Available Stock]
    G -->|Failed / Damaged / Short-Dated| I[Purchase Return PRN / Debit Note]
    H --> J[3-Way Invoice Matching: PO + GRN + Invoice]
    J --> K[Accounts Payable / Payment]
```

1. **Reorder Trigger:** Dynamic calculation factoring average daily consumption (ADC), pending PO quantities, and supplier lead time.
2. **Purchase Requisition (PR):** Raised by pharmacists for replenishments or emergency shortages.
3. **Approval Rules:**
   - Routine low-value: auto-approved or senior pharmacist sign-off.
   - High-value, narcotics, or non-formulary: mandatory Hospital Administrator approval.
   - *Maker-Checker:* The creator cannot approve their own PR.
4. **Purchase Order (PO):** Dispatched to supplier with unit rates, delivery timelines, and shelf-life clauses. Supports partial deliveries.
5. **Goods Receipt Note (GRN):** Captures batch number, manufacture date, expiry date, received quantity, bonus/free quantity, cost rate, and MRP.
   - *System Validation:* Hard stop on expired items or items with $< 6$ months remaining shelf life without override approval.
   - *Cold Chain Check:* Temperature logger validation at receiving dock.
6. **Quarantine & Release:** Items enter `Quarantine` status upon dock receipt. Senior/second pharmacist inspects packaging and cold-chain compliance before releasing to `Available`.
7. **3-Way Invoice Matching:** Compares PO line rates, GRN accepted quantities, and Supplier Invoice totals before triggering payment.
8. **Purchase Returns (PRN):** Generates vendor debit note and stock deduction for damaged, short-dated, or recalled consignments.

---

## 4. Store Management & Batch-Level Ledger

1. **Immutable Stock Ledger:** Every single physical movement (GRN receipt, SIV issue, dispense, return, adjustment, disposal) appends an immutable transaction record:
   $$\text{Stock on Hand} = \sum (\text{Receipts} + \text{Returns In}) - \sum (\text{Issues} + \text{Dispenses} + \text{Disposals})$$
2. **Batch Status Machine:**
   $$\text{Quarantine} \longrightarrow \text{Available} \longrightarrow \text{Reserved} \longrightarrow \text{Blocked} \longrightarrow \text{Expired} \longrightarrow \text{Recalled} \longrightarrow \text{Disposed}$$
3. **FEFO (First-Expiry, First-Out):** System automatically allocates and prompts the earliest-expiring available batch across all issues and dispenses.
4. **Controlled Substances Register:** Real-time log of Schedule drugs requiring:
   - Running physical balance
   - Prescribing doctor's license reference
   - Dual-pharmacist sign-off / witness on dispense
   - Daily physical-to-book reconciliation.
5. **Stock Counts & Adjustments:**
   - Periodic wall-to-wall counts & continuous rolling cycle counts (A-class items counted monthly, C-class annually).
   - Variances require reason codes (`breakage`, `evaporation`, `theft`, `counting_error`). Adjustments exceeding value thresholds require Admin approval.
6. **Reservation Mechanism:** When an outpatient or inpatient prescription is queued for dispensing, the batch quantity transitions to `Reserved` to prevent race conditions among concurrent pharmacists.

---

## 5. SIV (Stock Issue Voucher) & Distribution

Governs internal stock transfers from the Central Main Store to Dispensing Counters, Wards, Operating Theatres, and Departmental Cabinets.

```mermaid
flowchart LR
    A[Indent Raised: Ward / Counter] --> B[Main Store Review & Approval]
    B --> C[Create SIV with FEFO Batch Pick]
    C --> D[Issue: Stock Deducted from Main & In-Transit]
    D --> E[Destination Receipt & Verification]
    E --> F[Stock Becomes Available at Destination]
```

### Process Steps

1. **Indent (Internal Requisition):**
   - Ward nurse raises indent for floor stock or emergency tray.
   - Counter pharmacist indents to replenish daily dispensing stocks.
   - Automatic indent generated when sub-store falls below Par Level.
2. **Review & Batch Allocation:** Store pharmacist approves full or partial quantity. System picks batches via FEFO and validates destination shelf-life threshold (e.g., will not send $\le 60$-day expiry stock to a slow-moving ward).
3. **Issue & In-Transit State:** Main Store stock is decremented immediately; stock enters `In-Transit` status.
4. **Receipt Acknowledgement:** Receiving nurse or pharmacist inspects physical items, batches, and counts, and clicks **Acknowledge Receipt**. Only then does the stock become `Available` at the destination store.
5. **Discrepancy Handling:** Damaged or missing items in transit are flagged as receipt variances and routed to the storekeeper for resolution.

### Specialized Vouchers

- **Emergency SIV:** Bypasses preliminary approval for immediate life-saving supplies, with mandatory post-issue reconciliation.
- **Return to Store (RTS / SRV):** Returns excess, cancelled, or near-expiry floor stock from wards back to the Main Store.
- **Ward Floor Stock Consumption:** Nurse administration logs link directly to the patient encounter and generate the billable line item automatically.
- **Hospital Consumables:** Centralized management of non-pharmaceutical medical supplies (syringes, IV cannulas, gauze, lab reagents).

---

## 6. Expiry Date & Recall Management

### Prevention & Proactive Monitoring

- **Expiry Format:** Standardized `MM/YYYY` (valid through the final calendar day of the month) or exact `YYYY-MM-DD`.
- **Pre-dispense Verification:** Blocks dispensing if the batch expiry occurs prior to the end of the prescribed dosage duration:
  $$\text{Current Date} + \text{Prescription Duration (Days)} \le \text{Batch Expiry Date}$$
- **Color-Coded Near-Expiry Bands:**
  - 🟢 **> 180 Days:** Normal stock
  - 🟡 **90–180 Days:** Amber alert (monitor consumption rate)
  - 🟠 **30–90 Days:** Orange alert (prioritize issue, transfer to high-volume OPD, or return to vendor)
  - 🔴 **< 30 Days:** Red alert (immediate action required)
  - ⬛ **Expired:** Hard stop — automatically locked against any issue or dispense.

### Action Workflows

1. **Supplier Return (Short-Dated):** Return to vendor within contractual return windows.
2. **Inter-Store Load Balancing:** Reallocate near-expiry stock from slow-moving wards to high-turnover OPD counters.
3. **Quarantine & Disposal:** Expired stock is automatically transitioned to `Expired` and locked. Pharmacist generates a **Disposal / Write-off Note** documenting item, batch, quantity, financial loss, and destruction method (incineration, chemical denaturation). Admin signs off. Controlled drug destruction requires dual witness verification.
4. **Batch Recall Management:**
   - Entering a batch recall immediately locks the batch across **all** hospital locations (`Status = Recalled`).
   - System displays instantaneous location stock maps (Main Store, OPD, Wards).
   - Generates an instant patient trace audit identifying all patients who received the batch, notifying clinicians for follow-up.

---

## 7. Pharmacy Role-Based Access Control

| Action / Capability | Reception | Nurse | Doctor | Pharmacist | Lab Tech | Admin |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| View Stock Availability & Formulary | X | R (Ward + Main) | R | C/R/U | R (Consumables) | R |
| Raise Indent | X | C (Own Ward) | X | C (Counter) | C (Lab Stock) | X |
| Create PR / PO | X | X | X | C/R/U | X | R |
| Approve PO / Disposal Write-off | X | X | X | Senior Pharmacist | X | Approve All |
| GRN & Quarantine Quality Release | X | X | X | C/R/U (Dual Check) | X | R |
| Create SIV & Pick Batches | X | X | X | C/R/U | X | R |
| Acknowledge SIV Receipt | X | C/U (Own Ward) | X | C/U | C/U (Own Store)| X |
| Stock Counts & Adjustments | X | Count (Ward) | X | C/R/U | Count (Lab) | Approve High-Value |
| Item & Supplier Master Catalog | X | X | R | Propose | X | C/R/U |

---

## 8. Multi-User Concurrency & Integrity

1. **Pessimistic Row Locking on Batches:** Stock deductions (`UPDATE store_stock ... FOR UPDATE`) prevent double-dispensing and race conditions during high-volume OPD hours.
2. **Document Claim Locks:** Worklist items (Pending Indents, Pending GRNs, Dispensing Queue) feature `claimed_by` and `claimed_at` with timeout auto-release.
3. **Strict Separation of Duties:**
   $$\text{PO Creator} \neq \text{PO Approver}, \quad \text{GRN Receiver} \neq \text{Quarantine QC Releaser}, \quad \text{Write-off Proposer} \neq \text{Write-off Approver}$$
4. **Audit Logging:** Every ledger posting, temperature breach, status override, and recall action records user ID, timestamp, IP, and justification.

---

## 9. Database Schema & Data Model

### Core Entity Relationships

```mermaid
erDiagram
    ITEMS ||--o{ ITEM_BATCHES : has
    STORES ||--o{ STORE_STOCK : holds
    ITEM_BATCHES ||--o{ STORE_STOCK : located_in
    STORE_STOCK ||--o{ STOCK_LEDGER : audits
    PURCHASE_ORDERS ||--o{ PO_LINES : contains
    GOODS_RECEIPTS ||--o{ GRN_LINES : receives
    INDENTS ||--o{ INDENT_LINES : requests
    STOCK_ISSUE_VOUCHERS ||--o{ SIV_LINES : issues
```

### Table Definitions

- **`stores`**: `id`, `code`, `name`, `store_type` (`main`, `opd_counter`, `ipd_pharmacy`, `ward`, `crash_cart`, `quarantine`), `department_id`, `is_cold_chain`, `is_active`.
- **`suppliers`**: `id`, `code`, `name`, `tax_id`, `contact_person`, `phone`, `email`, `lead_time_days`, `is_active`.
- **`pharmacy_items`**: `id`, `item_code`, `generic_name`, `brand_name`, `dosage_form`, `strength`, `manufacturer`, `purchase_unit`, `issue_unit`, `dispense_unit`, `conversion_factor`, `reorder_level`, `min_level`, `max_level`, `storage_condition`, `is_controlled`, `is_high_alert`, `is_lasa`, `is_formulary`, `min_shelf_life_days`, `cost_price`, `selling_price`, `tax_percent`, `abc_class`, `ved_class`.
- **`item_batches`**: `id`, `item_id`, `batch_number`, `mfg_date`, `expiry_date`, `cost_price`, `selling_price`, `status` (`quarantine`, `available`, `reserved`, `blocked`, `expired`, `recalled`, `disposed`), `barcode`.
- **`store_stock`**: `id`, `store_id`, `item_id`, `batch_id`, `quantity_available`, `quantity_reserved`, `quantity_in_transit`, `version`.
- **`stock_ledger`**: `id`, `transaction_type` (`grn`, `siv_issue`, `siv_receipt`, `dispense`, `ward_admin`, `return_supplier`, `return_store`, `adjustment`, `disposal`), `voucher_id`, `store_id`, `item_id`, `batch_id`, `quantity_in`, `quantity_out`, `balance_after`, `unit_cost`, `actor_id`, `created_at`.
- **`purchase_orders` & `po_lines`**: `id`, `po_number`, `supplier_id`, `status` (`draft`, `pending_approval`, `approved`, `partially_received`, `completed`, `cancelled`), `total_amount`, `created_by`, `approved_by`.
- **`goods_receipts` & `grn_lines`**: `id`, `grn_number`, `po_id`, `supplier_id`, `store_id`, `invoice_number`, `delivery_note`, `status` (`quarantine`, `inspected`, `released`, `rejected`), `inspected_by`, `released_by`.
- **`indents` & `indent_lines`**: `id`, `indent_number`, `source_store_id`, `destination_store_id`, `status` (`draft`, `submitted`, `approved`, `partially_issued`, `fulfilled`, `rejected`), `priority` (`routine`, `urgent`, `stat`), `requested_by`, `approved_by`.
- **`stock_issue_vouchers` & `siv_lines`**: `id`, `siv_number`, `indent_id`, `from_store_id`, `to_store_id`, `status` (`created`, `in_transit`, `partially_received`, `received`, `cancelled`), `issued_by`, `received_by`, `issued_at`, `received_at`.
- **`stock_adjustments` & `disposals`**: `id`, `voucher_number`, `store_id`, `reason_code`, `notes`, `status` (`draft`, `pending_approval`, `approved`), `total_loss_value`, `created_by`, `approved_by`, `witness_by`.
- **`controlled_drug_register`**: `id`, `item_id`, `batch_id`, `store_id`, `prescription_id`, `patient_id`, `doctor_id`, `dispensed_by`, `witnessed_by`, `quantity_dispensed`, `quantity_wasted`, `running_balance`.
- **`cold_chain_logs`**: `id`, `store_id`, `equipment_id`, `temperature_celsius`, `recorded_by`, `is_breached`, `created_at`.

---

## 10. Key Reports & Analytics

1. **Real-time Stock by Batch & Location:** Complete inventory breakdown by store with live batch expiry dates and stock valuation.
2. **Immutable Stock Ledger Statement:** Audit trail of all movements per item/batch over any date range.
3. **Reorder & Shortage Forecaster:** Automated suggestion list factoring lead time and average consumption.
4. **Near-Expiry & Expiry Risk Report:** Value of stock expiring within 30/60/90/180 days categorized by store.
5. **Expired Stock & Disposal Summary:** Total write-off value, loss percentage, and disposal documentation.
6. **SIV & Indent Turnaround Tracker:** Time elapsed from indent submission to SIV issue and receipt acknowledgement.
7. **Ward Consumption vs Billing Reconciliation:** Audit comparing floor stock administered by nurses against patient billing entries.
8. **Supplier Performance Index:** Vendor lead time accuracy, fill rate, and shelf-life compliance at delivery.
9. **Controlled Substances Register Ledger:** Regulatory narcotics log with running balances, witness signatures, and wastage tracking.
10. **Batch Recall Traceability Report:** Instant log of where a recalled batch is stored and all patients who received it.

---

## 11. Implementation & Build Order

```mermaid
gantt
    title Pharmacy Module Build Order
    dateFormat  X
    axisFormat  Day %d
    section Phase 1: Foundation
    Item Master, Suppliers, Stores & Schema Migration        :active, p1, 0, 3
    Batch-Level Stock Ledger & FEFO Dispensing Engine        :p2, 3, 6
    section Phase 2: Purchasing
    Requisitions, Purchase Orders, and GRN with Quarantine   :p3, 6, 9
    3-Way Matching & Purchase Returns (PRN)                  :p4, 9, 11
    section Phase 3: Distribution
    Indents, SIV Creation, In-Transit & Receipt Ack          :p5, 11, 14
    Ward Floor Stock, Par Levels & Emergency SIV             :p6, 14, 16
    section Phase 4: Control & Compliance
    Near-Expiry Dashboard, Hard Stop & Disposal Write-off   :p7, 16, 18
    Controlled Drug Register, Cold Chain & Batch Recall      :p8, 18, 20
    section Phase 5: Reports & Polish
    Analytics, Supplier Index, Inventory Valuation & Audits  :p9, 20, 22
```
