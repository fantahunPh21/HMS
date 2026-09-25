import type { Vitals, OpdStatus, ClosureGateStatus, EncounterAddendum } from '@hms/shared';
import { apiRequest } from '../lib/api';

/** Matches the joined row server/src/modules/opdVisits/service.ts returns. */
export interface OpdVisit {
  id: string;
  visit_id: string;
  token_number?: string | null;
  patient_id: string;
  mrn: string;
  full_name: string;
  gender?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  allergies?: string | null;
  department_id: string | null;
  status: OpdStatus;
  payer_category?: string;
  insurance_policy_number?: string | null;
  insurance_pre_auth_code?: string | null;
  copay_amount_cents?: number;
  queue_priority?: 'routine' | 'urgent' | 'stat';
  news2_score?: number | null;
  news2_risk?: string | null;
  vitals: Vitals | null;
  notes: string | null;
  diagnosis_code: string | null;
  consultation_addenda?: EncounterAddendum[] | string | null;
  closure_notes?: string | null;
  claimed_by?: string | null;
  claimed_at?: string | null;
  created_by: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CheckInInput {
  patient_id: string;
  department_id?: string;
  payer_category?: string;
  insurance_policy_number?: string;
  insurance_pre_auth_code?: string;
  copay_amount_cents?: number;
  queue_priority?: 'routine' | 'urgent' | 'stat';
}

export interface TriageInput {
  vitals: Vitals;
  queue_priority?: 'routine' | 'urgent' | 'stat';
  news2_score?: number;
  news2_risk?: string;
}

export interface ConsultationInput {
  notes?: string;
  diagnosis_code?: string;
}

export async function getQueue(
  token: string,
  status?: string,
  queueType?: 'triage' | 'doctor' | 'fulfillment' | 'archive',
): Promise<OpdVisit[]> {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (queueType) params.append('queue_type', queueType);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<OpdVisit[]>(`/api/opd-visits${q}`, { token });
}

export async function checkDuplicateEncounter(
  token: string,
  patientId: string,
): Promise<{ hasOpenEncounter: boolean; encounter: OpdVisit | null }> {
  return apiRequest(`/api/opd-visits/check-duplicate?patient_id=${encodeURIComponent(patientId)}`, { token });
}

export async function getClosureGates(token: string, id: string): Promise<ClosureGateStatus> {
  return apiRequest<ClosureGateStatus>(`/api/opd-visits/${id}/closure-gates`, { token });
}

export async function checkInPatient(token: string, input: CheckInInput): Promise<OpdVisit> {
  return apiRequest<OpdVisit>('/api/opd-visits', { method: 'POST', body: input, token });
}

export async function claimOpdVisit(token: string, id: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/claim`, { method: 'PATCH', token });
}

export async function unclaimOpdVisit(token: string, id: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/unclaim`, { method: 'PATCH', token });
}

export async function startTriage(token: string, id: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/triage/start`, { method: 'PATCH', token });
}

export async function completeTriage(token: string, id: string, input: TriageInput): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/triage/complete`, { method: 'PATCH', body: input, token });
}

export async function startConsultation(token: string, id: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/consultation/start`, { method: 'PATCH', token });
}

export async function completeConsultation(token: string, id: string, input: ConsultationInput): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/consultation/complete`, { method: 'PATCH', body: input, token });
}

export async function closeEncounter(token: string, id: string, closureNotes?: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/close`, { method: 'PATCH', body: { closure_notes: closureNotes }, token });
}

export async function exitEncounter(
  token: string,
  id: string,
  status: 'cancelled' | 'no_show' | 'left_without_being_seen',
  reason?: string,
): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/exit`, { method: 'PATCH', body: { status, reason }, token });
}

export async function addConsultationAddendum(token: string, id: string, note: string): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/addenda`, { method: 'POST', body: { note }, token });
}

export async function updateVitals(token: string, id: string, vitals: Vitals): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/vitals`, {
    method: 'PATCH',
    body: vitals,
    token,
  });
}

export async function updateConsultation(
  token: string,
  id: string,
  input: ConsultationInput,
): Promise<OpdVisit> {
  return apiRequest<OpdVisit>(`/api/opd-visits/${id}/consultation`, {
    method: 'PATCH',
    body: input,
    token,
  });
}
