import type { Vitals } from './vitals.js';

export interface EmrPatientProfile {
  id: string;
  mrn: string;
  full_name: string;
  full_name_amharic?: string | null;
  date_of_birth: string | null;
  dob_estimated?: boolean;
  ethiopian_dob?: string | null;
  sex: string | null;
  kebele: string | null;
  woreda: string | null;
  phone: string | null;
  phone_owner?: string | null;
  payer_category: string | null;
  allergy_status?: string | null;
  allergies_list?: unknown;
  is_confidential?: boolean;
  patient_status?: string;
  created_at: string;
  updated_at: string;
}

export type ProblemStatus = 'active' | 'chronic' | 'resolved' | 'ruled_out';
export type ProblemVerificationStatus = 'confirmed' | 'suspected' | 'provisional';

export interface CuratedProblem {
  id: string;
  patient_id: string;
  diagnosis_code: string;
  diagnosis_title: string;
  status: ProblemStatus;
  verification_status: ProblemVerificationStatus;
  onset_date: string | null;
  resolved_date: string | null;
  recorded_by: string;
  author_name?: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export type NoteStatus = 'draft' | 'signed' | 'amended' | 'entered_in_error';

export interface ClinicalNoteAddendum {
  id: string;
  note_id: string;
  added_by: string;
  author_name?: string;
  content: string;
  created_at: string;
}

export interface ClinicalNote {
  id: string;
  patient_id: string;
  encounter_type: 'opd' | 'ipd' | 'emergency' | 'general';
  encounter_id?: string | null;
  title: string;
  note_type: 'soap_progress' | 'admission_hpi' | 'nursing_assessment' | 'discharge_summary' | 'consult_note' | 'general';
  content: string;
  status: NoteStatus;
  author_id: string;
  author_name: string;
  author_role: string;
  signed_at?: string | null;
  signed_by?: string | null;
  amended_reason?: string | null;
  is_sensitive?: boolean;
  sensitive_category?: 'hiv' | 'mental_health' | 'tb' | 'reproductive' | 'general';
  addenda?: ClinicalNoteAddendum[];
  created_at: string;
  updated_at: string;
}

export type IdentifierType = 'mrn' | 'national_id_fayda' | 'passport' | 'kebele_id' | 'retired_mrn' | 'barcode_wristband';

export interface PatientIdentifier {
  id: string;
  patient_id: string;
  identifier_type: IdentifierType;
  identifier_value: string;
  is_primary: boolean;
  status: 'active' | 'retired' | 'replaced';
  created_at: string;
}

export type MedicationStatus = 'prescribed' | 'dispensed' | 'administered' | 'held' | 'stopped' | 'patient_reported';

export interface MedicationProfileItem {
  id: string;
  patient_id: string;
  source: 'opd_rx' | 'ipd_mar' | 'outside_reported';
  source_id?: string;
  drug_name: string;
  dosage: string;
  route: string;
  frequency: string;
  duration?: string;
  status: MedicationStatus;
  prescribed_by?: string;
  prescribed_at?: string;
  dispensed_at?: string;
  administered_count?: number;
  stopped_reason?: string;
  stopped_at?: string;
  is_high_alert?: boolean;
  created_at: string;
}

export interface LabDiagnosticEntry {
  id: string;
  order_id: string;
  source: 'opd' | 'ipd';
  test_type: string;
  status: 'ordered' | 'sample_collected' | 'analyzing' | 'resulted' | 'verified' | 'reviewed';
  released: boolean;
  result: string | null;
  reference_range?: string | null;
  unit?: string | null;
  flagged: boolean;
  critical: boolean;
  instrument_name?: string | null;
  method?: string | null;
  released_at?: string | null;
  created_at: string;
}

export interface LongitudinalVitalsPoint {
  id: string;
  recorded_at: string;
  source: 'opd' | 'ipd_bedside';
  temperatureC?: number | null;
  pulseBpm?: number | null;
  bloodPressureSystolic?: number | null;
  bloodPressureDiastolic?: number | null;
  respiratoryRateBpm?: number | null;
  spo2Percent?: number | null;
  weightKg?: number | null;
  heightCm?: number | null;
  bmi?: number | null;
  news2_score?: number | null;
  author_name?: string;
}

export interface ImmunizationRecord {
  id: string;
  patient_id: string;
  vaccine_name: string;
  dose_number: number;
  batch_number?: string;
  administered_at: string;
  administered_by: string;
  facility_name?: string;
  next_due_date?: string | null;
  notes?: string | null;
}

export type PastHistoryCategory = 'medical' | 'surgical' | 'family' | 'social' | 'obstetric';

export interface PastHistoryItem {
  id: string;
  patient_id: string;
  category: PastHistoryCategory;
  condition_or_procedure: string;
  onset_year?: string;
  notes?: string | null;
  recorded_by: string;
  created_at: string;
}

export type CareAlertCategory = 'isolation' | 'resuscitation_code' | 'fall_risk' | 'pressure_ulcer_risk' | 'allergy_critical' | 'sensitive_record';

export interface CareAlert {
  id: string;
  patient_id: string;
  category: CareAlertCategory;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  details?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface EmrProblemEntry {
  diagnosis_code: string;
  description: string;
  first_recorded: string;
  last_recorded: string;
  occurrence_count: number;
}

export interface EmrMedicationEntry {
  id: string;
  rx_id: string;
  source: 'opd' | 'ipd';
  source_id: string;
  items: unknown;
  status: 'ordered' | 'dispensed';
  created_at: string;
}

export interface EmrLabEntry {
  id: string;
  order_id: string;
  source: 'opd' | 'ipd';
  test_type: string;
  status: 'ordered' | 'sample_collected' | 'resulted';
  result: string | null;
  flagged: boolean;
  created_at: string;
}

export interface EmrEncounterTimelineItem {
  id: string;
  encounter_type: 'opd_visit' | 'admission' | 'referral';
  document_id: string;
  date: string;
  summary: string;
  details: {
    status?: string;
    vitals?: Vitals | null;
    notes?: string | null;
    diagnosis_code?: string | null;
    diagnosis_description?: string | null;
    ward_name?: string | null;
    bed_code?: string | null;
    discharge_date?: string | null;
    discharge_summary?: string | null;
    facility?: string | null;
    direction?: string | null;
    reason?: string | null;
  };
}

export interface MergeSafeguardResult {
  can_merge: boolean;
  blocking_reasons: string[];
  warnings: string[];
  survivor: EmrPatientProfile;
  candidate: EmrPatientProfile;
}

export interface ChartAccessLog {
  id: string;
  patient_id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  section_accessed: string;
  reason?: string;
  is_break_glass?: boolean;
  created_at: string;
}

export interface PatientEmrRecord {
  patient: EmrPatientProfile;
  problem_list: EmrProblemEntry[];
  curated_problems: CuratedProblem[];
  medications: EmrMedicationEntry[];
  medication_profile: MedicationProfileItem[];
  lab_history: EmrLabEntry[];
  lab_diagnostics: LabDiagnosticEntry[];
  timeline: EmrEncounterTimelineItem[];
  clinical_notes: ClinicalNote[];
  vitals_trends: LongitudinalVitalsPoint[];
  immunizations: ImmunizationRecord[];
  past_history: PastHistoryItem[];
  care_alerts: CareAlert[];
  identifiers: PatientIdentifier[];
}

