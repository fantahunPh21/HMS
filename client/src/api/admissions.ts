import type {
  Vitals,
  AdmissionOrder,
  BedStay,
  VitalsObservation,
  NursingNote,
  InpatientProgressNote,
  InpatientMedicationOrder,
  MarAdministrationRecord,
  SbarHandover,
  DischargeClearanceReport,
  DischargeType,
  DeathDetails,
  BedTier,
  AdmissionUrgency,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export interface ChartEntry {
  type: 'vitals' | 'rounds';
  note: string;
  vitals: Vitals | null;
  author_id: string;
  at: string;
}

export interface Admission {
  id: string;
  admission_id: string;
  admission_order_id?: string | null;
  patient_id: string;
  mrn: string;
  full_name: string;
  full_name_amharic?: string | null;
  ward_id: string | null;
  ward_name: string | null;
  bed_id: string | null;
  bed_code: string | null;
  bed_tier?: string | null;
  admission_status?: string;
  admit_date: string;
  discharge_date: string | null;
  discharge_type?: DischargeType | null;
  discharge_summary: string | null;
  deposit_amount?: number;
  payer_category?: string;
  chart_entries: ChartEntry[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateAdmissionOrderInput {
  patient_id: string;
  source_encounter_type?: 'opd_visit' | 'emergency' | 'direct';
  source_encounter_id?: string | null;
  primary_diagnosis_code?: string | null;
  primary_diagnosis_name?: string | null;
  target_ward_id?: string | null;
  target_bed_tier: BedTier;
  urgency: AdmissionUrgency;
  clinical_indication: string;
  special_precautions?: string | null;
}

export interface AdmitInput {
  patient_id: string;
  ward_id: string;
  bed_id: string;
  admission_order_id?: string | null;
  deposit_amount?: number;
  payer_category?: string;
}

export interface TransferBedInput {
  destination_ward_id: string;
  destination_bed_id: string;
  transfer_reason: string;
}

export interface ChartEntryInput {
  note: string;
  vitals?: Vitals;
}

export async function listActiveAdmissions(token: string): Promise<Admission[]> {
  return apiRequest<Admission[]>('/api/admissions', { token });
}

export async function getAdmissionById(token: string, id: string): Promise<Admission> {
  return apiRequest<Admission>(`/api/admissions/${id}`, { token });
}

export async function createAdmissionOrder(token: string, input: CreateAdmissionOrderInput): Promise<AdmissionOrder> {
  return apiRequest<AdmissionOrder>('/api/admissions/orders', { method: 'POST', body: input, token });
}

/** The list endpoint joins in names for display. */
export type PendingAdmissionOrder = AdmissionOrder & {
  patient_name?: string;
  mrn?: string;
  target_ward_name?: string;
};

export async function listPendingAdmissionOrders(token: string): Promise<PendingAdmissionOrder[]> {
  return apiRequest<PendingAdmissionOrder[]>('/api/admissions/orders/pending', { token });
}

export async function admitPatient(token: string, input: AdmitInput): Promise<Admission> {
  return apiRequest<Admission>('/api/admissions', { method: 'POST', body: input, token });
}

export async function transferBed(token: string, admissionId: string, input: TransferBedInput): Promise<Admission> {
  return apiRequest<Admission>(`/api/admissions/${admissionId}/transfer`, { method: 'POST', body: input, token });
}

export async function updateBedCleaningStatus(
  token: string,
  bedId: string,
  action: 'request_cleaning' | 'start_cleaning' | 'complete_cleaning',
): Promise<unknown> {
  return apiRequest<unknown>(`/api/admissions/beds/${bedId}/cleaning`, { method: 'POST', body: { action }, token });
}

export async function addVitalsObservation(
  token: string,
  admissionId: string,
  input: { vitals: Vitals; notes?: string; observed_at?: string },
): Promise<VitalsObservation> {
  return apiRequest<VitalsObservation>(`/api/admissions/${admissionId}/vitals-observations`, {
    method: 'POST',
    body: input,
    token,
  });
}

export async function addNursingNote(
  token: string,
  admissionId: string,
  input: {
    category: 'routine_care' | 'wound_dressing' | 'intake_output' | 'incident' | 'doctor_communication';
    note: string;
    pain_score?: number;
    fluid_intake_ml?: number;
    fluid_output_ml?: number;
  },
): Promise<NursingNote> {
  return apiRequest<NursingNote>(`/api/admissions/${admissionId}/nursing-notes`, {
    method: 'POST',
    body: input,
    token,
  });
}

export async function addProgressNote(
  token: string,
  admissionId: string,
  input: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
    diet_orders?: string;
    resuscitation_status?: 'full_code' | 'dnr' | 'limited';
  },
): Promise<InpatientProgressNote> {
  return apiRequest<InpatientProgressNote>(`/api/admissions/${admissionId}/progress-notes`, {
    method: 'POST',
    body: input,
    token,
  });
}

export async function getAdmissionTimeline(
  token: string,
  admissionId: string,
): Promise<{
  vitals: VitalsObservation[];
  nursingNotes: NursingNote[];
  progressNotes: InpatientProgressNote[];
  bedStays: BedStay[];
}> {
  return apiRequest(`/api/admissions/${admissionId}/timeline`, { token });
}

export async function createInpatientMedOrder(
  token: string,
  admissionId: string,
  input: Record<string, unknown>,
): Promise<InpatientMedicationOrder> {
  return apiRequest<InpatientMedicationOrder>(`/api/admissions/${admissionId}/med-orders`, {
    method: 'POST',
    body: input,
    token,
  });
}

export async function listInpatientMedOrders(token: string, admissionId: string): Promise<InpatientMedicationOrder[]> {
  return apiRequest<InpatientMedicationOrder[]>(`/api/admissions/${admissionId}/med-orders`, { token });
}

export async function administerMarDose(
  token: string,
  admissionId: string,
  input: Record<string, unknown>,
): Promise<MarAdministrationRecord> {
  return apiRequest<MarAdministrationRecord>(`/api/admissions/${admissionId}/mar`, {
    method: 'POST',
    body: input,
    token,
  });
}

export async function listMarAdministrations(
  token: string,
  admissionId: string,
): Promise<MarAdministrationRecord[]> {
  return apiRequest<MarAdministrationRecord[]>(`/api/admissions/${admissionId}/mar`, { token });
}

export async function getDischargeClearance(token: string, admissionId: string): Promise<DischargeClearanceReport> {
  return apiRequest<DischargeClearanceReport>(`/api/admissions/${admissionId}/clearance-gates`, { token });
}

export async function chartVitals(
  token: string,
  id: string,
  input: ChartEntryInput,
): Promise<Admission> {
  return apiRequest<Admission>(`/api/admissions/${id}/chart/vitals`, {
    method: 'PATCH',
    body: input,
    token,
  });
}

export async function chartRounds(
  token: string,
  id: string,
  input: ChartEntryInput,
): Promise<Admission> {
  return apiRequest<Admission>(`/api/admissions/${id}/chart/rounds`, {
    method: 'PATCH',
    body: input,
    token,
  });
}

export async function dischargePatient(
  token: string,
  id: string,
  dischargeSummary: string,
  dischargeType: DischargeType = 'recovered',
  deathDetails?: DeathDetails,
): Promise<Admission> {
  return apiRequest<Admission>(`/api/admissions/${id}/discharge`, {
    method: 'PATCH',
    body: { discharge_summary: dischargeSummary, discharge_type: dischargeType, death_details: deathDetails },
    token,
  });
}

export async function createSbarHandover(token: string, input: Record<string, unknown>): Promise<SbarHandover> {
  return apiRequest<SbarHandover>('/api/admissions/handovers', { method: 'POST', body: input, token });
}

export async function acknowledgeSbarHandover(token: string, handoverId: string): Promise<SbarHandover> {
  return apiRequest<SbarHandover>(`/api/admissions/handovers/${handoverId}/ack`, { method: 'PATCH', token });
}

export async function listWardHandovers(token: string, wardId: string): Promise<SbarHandover[]> {
  return apiRequest<SbarHandover[]>(`/api/admissions/handovers/ward/${wardId}`, { token });
}
