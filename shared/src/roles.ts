/**
 * The core 6 roles per docs/WORKFLOW_DESIGN.md:
 * - Reception (Registration, appointments, check-in, bed requests, billing & payments, discharge paperwork)
 * - Nurse (Triage & vitals, nursing notes, inpatient medication administration, ward & bed status, bedside sample collection)
 * - Doctor (Consultation, diagnosis, orders, lab result review/ack, discharge order)
 * - Pharmacist (Prescription verification, dispensing, medicine stock)
 * - LabTechnician (Specimen collection & tracking, test processing, result entry & verification, critical-value alerts, lab consumables stock)
 * - Admin (User & role management, master data, reports, audit logs)
 *
 * Plus legacy aliases for backward compatibility.
 */
export const ROLES = [
  'Reception',
  'Nurse',
  'Doctor',
  'Pharmacist',
  'LabTechnician',
  'Admin',
  'Cashier',
  'HMISFocalPerson',
  'SystemAdministrator',
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

