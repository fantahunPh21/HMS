import type { Vitals } from './vitals';
import type { PayerCategory } from './payerCategories';
import type { News2Result } from './opd';

export type BedStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'needs_cleaning'
  | 'cleaning'
  | 'maintenance'
  | 'blocked';

export type BedTier = 'general' | 'semi_private' | 'private' | 'icu' | 'isolation' | 'maternity' | 'pediatric';

export type AdmissionUrgency = 'routine' | 'urgent' | 'emergency';

export type AdmissionStatus =
  | 'admitted'
  | 'discharge_planned'
  | 'discharge_ordered'
  | 'discharged'
  | 'transferred_out'
  | 'deceased';

export type DischargeType =
  | 'recovered'
  | 'improved'
  | 'referred_higher_facility'
  | 'transferred_internal'
  | 'against_medical_advice_ama'
  | 'absconded'
  | 'death';

export interface DeathDetails {
  time_of_death: string;
  cause_of_death: string;
  certified_by_doctor_id: string;
  certified_by_doctor_name: string;
  mortuary_handed_over_at?: string;
  mortuary_received_by?: string;
}

export interface AdmissionOrder {
  id: string;
  order_id: string; // e.g. HMS-ADMORD-2026-00001
  patient_id: string;
  source_encounter_type: 'opd_visit' | 'emergency' | 'direct';
  source_encounter_id?: string | null;
  admitting_doctor_id: string;
  admitting_doctor_name: string;
  primary_diagnosis_code?: string | null;
  primary_diagnosis_name?: string | null;
  target_ward_id?: string | null;
  target_bed_tier: BedTier;
  urgency: AdmissionUrgency;
  clinical_indication: string;
  special_precautions?: string | null; // e.g. Contact Isolation, Fall Risk
  status: 'pending' | 'bed_assigned' | 'admitted' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export interface BedStay {
  id: string;
  admission_id: string;
  ward_id: string;
  ward_name: string;
  bed_id: string;
  bed_code: string;
  started_at: string;
  ended_at: string | null;
  transfer_reason?: string | null;
  sending_confirmed_by?: string | null;
  receiving_confirmed_by?: string | null;
}

export interface VitalsObservation {
  id: string;
  admission_id: string;
  observed_at: string; // client/bedside observation time
  recorded_at: string; // server recorded time
  recorded_by: string;
  author_name: string;
  vitals: Vitals;
  news2?: News2Result | null;
  notes?: string | null;
  is_entered_in_error?: boolean;
  error_reason?: string | null;
}

export interface NursingNote {
  id: string;
  admission_id: string;
  recorded_at: string;
  recorded_by: string;
  author_name: string;
  category: 'routine_care' | 'wound_dressing' | 'intake_output' | 'incident' | 'doctor_communication';
  note: string;
  pain_score?: number | null; // 0 - 10
  fluid_intake_ml?: number | null;
  fluid_output_ml?: number | null;
}

export interface InpatientProgressNote {
  id: string;
  admission_id: string;
  recorded_at: string;
  recorded_by: string;
  doctor_name: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  diet_orders?: string | null;
  resuscitation_status?: 'full_code' | 'dnr' | 'limited';
}

export type MarDoseStatus = 'scheduled' | 'given' | 'held' | 'refused' | 'missed';

export interface InpatientMedicationOrder {
  id: string;
  admission_id: string;
  item_id: string;
  drug_name: string;
  dosage: string;
  route: 'oral' | 'iv' | 'im' | 'sc' | 'topical' | 'inhalation' | 'rectal';
  frequency: string; // e.g. "Q8H", "TID", "BID", "ONCE", "PRN"
  schedule_times?: string[]; // e.g. ["08:00", "14:00", "20:00"]
  is_high_alert: boolean;
  is_prn: boolean;
  prn_max_doses_24h?: number | null;
  prescribed_by_id: string;
  prescribed_by_name: string;
  start_date: string;
  end_date?: string | null;
  status: 'active' | 'completed' | 'discontinued';
  discontinue_reason?: string | null;
  created_at: string;
}

export interface MarAdministrationRecord {
  id: string;
  admission_id: string;
  order_id: string;
  drug_name: string;
  scheduled_time: string;
  status: MarDoseStatus;
  administered_at: string | null;
  administered_by_id: string | null;
  administered_by_name: string | null;
  batch_number?: string | null;
  stock_location_id?: string | null;
  dose_given?: string | null;
  reason_held_or_refused?: string | null;
  co_signed_by_id?: string | null; // required for high-alert drugs
  co_signed_by_name?: string | null;
}

export interface SbarHandover {
  id: string;
  ward_id: string;
  shift_date: string;
  shift_type: 'morning' | 'afternoon' | 'night';
  handover_from_staff_id: string;
  handover_from_name: string;
  handover_to_staff_id?: string | null;
  handover_to_name?: string | null;
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  flagged_patient_ids?: string[];
  acknowledged_at?: string | null;
  created_at: string;
}

export interface DischargeClearanceReport {
  admission_id: string;
  can_discharge: boolean;
  pending_critical_lab_count: number;
  pending_lab_orders_count: number;
  undispensed_discharge_meds_count: number;
  unsettled_balance: number;
  is_financial_cleared: boolean;
  nurse_checklist_completed: boolean;
  blocking_reasons: string[];
}
