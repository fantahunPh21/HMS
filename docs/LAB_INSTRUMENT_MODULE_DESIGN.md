# Laboratory Equipment Integration & Instrument Management Module

## 1. Overview & Architectural Principle
In modern hospital laboratories, a test is not merely an entry in a catalog. The system models the full chain:
$$\text{Test} \longrightarrow \text{Method} \longrightarrow \text{Instrument} \longrightarrow \text{Result}$$

This architecture allows the same test (e.g., Creatinine, Hemoglobin, Glucose) to be run across different analyzers (e.g., Sysmex XN-550, Roche Cobas c311, GeneXpert, POC handhelds, or Manual Bench) while maintaining distinct reference ranges, decimal precision, calibration logs, quality control rules, and full audit traceability.

---

## 2. Instrument Master
Every laboratory instrument is registered with identification, capacity, protocol, and operational status:
- **Identifier & Codes**: Unique internal code (`INST-HEM-01`), serial number, manufacturer, and model.
- **Department / Discipline**: Hematology, Biochemistry, Immunoassay, Coagulation, Urinalysis, Microbiology, Blood Gas, POC, Manual Bench.
- **Connectivity Types**:
  1. *Bidirectional*: LIS pushes worklists to the analyzer by accession barcode; analyzer queries and sends results automatically.
  2. *One-Way*: Technician loads specimen; analyzer sends results matched by accession barcode.
  3. *File Export*: Analyzer exports CSV/text files to a monitored folder; parsed automatically.
  4. *Manual Entry*: Form-based entry with strict range and data-type validation.
  5. *POC Docking*: Glucometers, blood gas, and rapid test devices recording device ID and operator ID.
- **Status & Hard Stops**: `active`, `maintenance`, `out_of_service`, `calibration_due`.
  - Setting an instrument to `out_of_service` immediately reroutes new specimens to backup instruments.

---

## 3. Test-to-Instrument Mapping & Methods
- Each test is mapped to one or more methods and instruments.
- Mapping parameters:
  - Analyzer-specific test code (e.g. `HGB-SYSMEX`).
  - Unit of measure and decimal precision.
  - Method/instrument specific reference ranges (`ref_low`, `ref_high`, `critical_low`, `critical_high`).
  - Primary vs. Backup routing hierarchy.
- Every result record permanently stores `instrument_id`, `method_name`, and reagent lot number.

---

## 4. Barcode Specimen Tracking & Chain of Custody
- **Accessioning**: Barcode label generated at bedside or OPD phlebotomy (`HMS-LAB-...`).
- **Chain of Custody Events**:
  $$\text{Collected} \longrightarrow \text{Received in Lab} \longrightarrow \text{Aliquoted} \longrightarrow \text{Loaded on Analyzer} \longrightarrow \text{Resulted} \longrightarrow \text{Stored in Rack} \longrightarrow \text{Discarded}$$
- **Sample Archival**: Records rack ID, shelf, position, and retention expiry date.
- **Aliquoting**: Parent-child specimen links for multi-bench split tubes.
- **Serum Indices**: Analyzers report Hemolysis (H), Lipemia (L), and Icterus (I) indices alongside results.

---

## 5. Quality Control (QC) & Westgard Multirule Engine
- **QC Materials**: Control lots with Level 1 (Low), Level 2 (Normal), and Level 3 (High), target mean, and standard deviation (SD).
- **Automated Rule Evaluation**:
  - `1_2s` (Warning): 1 control point exceeds $\text{Mean} \pm 2\text{SD}$.
  - `1_3s` (Reject): 1 control point exceeds $\text{Mean} \pm 3\text{SD}$.
  - `2_2s` (Reject): 2 consecutive control points exceed $\text{Mean} \pm 2\text{SD}$ on the same side.
  - `R_4s` (Reject): Within-run range between 2 controls exceeds $4\text{SD}$.
  - `4_1s` (Reject): 4 consecutive points exceed $\text{Mean} \pm 1\text{SD}$ on the same side.
  - `10_x` (Reject): 10 consecutive points fall on the same side of the mean.
- **Release Hard Stop**: When a QC run fails or is rejected, results for that test on that instrument are **blocked from release** until a documented corrective action is recorded and signed off by a Senior Lab Tech or Admin.
- **Levey-Jennings Visuals**: Interactive Z-score plots across daily shifts.

---

## 6. Maintenance, Calibration, & Reagents
- **Calibration Records**: Calibrator lot numbers, slope, intercept, and acceptance sign-offs.
- **Preventive Maintenance**: Daily, weekly, and monthly electronic checklists.
- **Breakdown & Downtime Tracking**: Fault logging, engineer visits, resolution times, and downtime metrics.
- **Reagent On-Board Tracking**: Lot numbers, onboard test countdowns, and FEFO expiry tracking.

---

## 7. Smarter Result Handling & Auto-Verification
- **Auto-Verification Engine**: Results passing all criteria (within normal limits, no analyzer error flags, no delta check failure, and QC active/passed) are released automatically.
- **Delta Checks**: Flags implausible shifts compared to the patient's previous historical results (e.g. $>35\%$ variance).
- **Calculated Tests**:
  - *eGFR* via 2021 CKD-EPI formula from Creatinine, Age, and Gender.
  - *Anion Gap* ($Na - [Cl + HCO_3]$).
  - *A/G Ratio* ($Albumin / [Total Protein - Albumin]$).
  - *LDL* ($Total Chol - HDL - Triglycerides / 5$).
- **Reruns & Dilutions**: Supports dilution factors (e.g. $1:10$) for out-of-linearity specimens.

---

## 8. Microbiology & Special Disciplines
- **Microbiology Workflow**:
  $$\text{Planted} \longrightarrow \text{Growth Observed} \longrightarrow \text{Organism Isolated} \longrightarrow \text{AST Completed} \longrightarrow \text{Final Report}$$
- **Antibiotic Susceptibility Testing (AST)**: S / I / R grading with Minimum Inhibitory Concentration (MIC) values.
- **Blood Bank & Histopathology**: Blood grouping/crossmatch inventory and structured microscopic templates.

---

## 9. Roles & Permissions (Lab Scope)
| Action | Lab Tech | Senior Lab Tech | Doctor | Admin |
| :--- | :---: | :---: | :---: | :---: |
| Process Specimens & Enter Results | C / R / U | C / R / U | X | R |
| Verify & Release Results (Maker-Checker) | C / U (no self-verify) | C / U | X | Approve |
| Register / Edit Instruments & Mappings | X | Propose / Edit | X | C / R / U |
| Run QC & Log Maintenance | C / R / U | C / R / U | X | R |
| Override QC Failure / Sign Corrective Action | X | Approve | X | Approve |
| Configure Reference Ranges & Auto-Rules | X | Propose | R | C / R / U |
| View Final Reports & Acknowledge | R | R | R (Ack) | R |
