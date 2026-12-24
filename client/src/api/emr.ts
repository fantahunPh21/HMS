import type {
  PatientEmrRecord,
  CuratedProblem,
  ClinicalNote,
  ClinicalNoteAddendum,
  ImmunizationRecord,
  PastHistoryItem,
  CareAlert,
  MergeSafeguardResult,
  MedicationProfileItem,
  LabDiagnosticEntry,
  LongitudinalVitalsPoint,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export type {
  PatientEmrRecord,
  CuratedProblem,
  ClinicalNote,
  ClinicalNoteAddendum,
  ImmunizationRecord,
  PastHistoryItem,
  CareAlert,
  MergeSafeguardResult,
  MedicationProfileItem,
  LabDiagnosticEntry,
  LongitudinalVitalsPoint,
};

export async function getPatientEmr(token: string, patientId: string): Promise<PatientEmrRecord> {
  return apiRequest<PatientEmrRecord>(`/api/patients/${encodeURIComponent(patientId)}/emr`, {
    token,
  });
}

export async function validateMergeSafeguards(
  token: string,
  survivor_id: string,
  retired_id: string,
): Promise<MergeSafeguardResult> {
  return apiRequest<MergeSafeguardResult>('/api/patients/merge/validate', {
    method: 'POST',
    token,
    body: JSON.stringify({ survivor_id, retired_id }),
  });
}

export async function mergePatients(
  token: string,
  survivor_id: string,
  retired_id: string,
  reason: string,
  second_approver_id?: string,
): Promise<any> {
  return apiRequest('/api/patients/merge', {
    method: 'POST',
    token,
    body: JSON.stringify({ survivor_id, retired_id, reason, second_approver_id }),
  });
}

export async function unmergePatients(
  token: string,
  merge_id: string,
  reason: string,
): Promise<{ success: boolean; message: string }> {
  return apiRequest('/api/patients/unmerge', {
    method: 'POST',
    token,
    body: JSON.stringify({ merge_id, reason }),
  });
}

export async function addCuratedProblem(
  token: string,
  patientId: string,
  input: { diagnosis_code: string; diagnosis_title?: string; status?: string; onset_date?: string; notes?: string },
): Promise<CuratedProblem> {
  return apiRequest<CuratedProblem>(`/api/patients/${encodeURIComponent(patientId)}/problems`, {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function updateCuratedProblemStatus(
  token: string,
  problemId: string,
  status: string,
  notes?: string,
): Promise<CuratedProblem> {
  return apiRequest<CuratedProblem>(`/api/patients/problems/${encodeURIComponent(problemId)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status, notes }),
  });
}

export async function createClinicalNote(
  token: string,
  patientId: string,
  input: {
    encounter_type?: string;
    encounter_id?: string;
    title: string;
    note_type?: string;
    content: string;
    is_sensitive?: boolean;
    sensitive_category?: string;
    is_draft?: boolean;
  },
): Promise<ClinicalNote> {
  return apiRequest<ClinicalNote>(`/api/patients/${encodeURIComponent(patientId)}/notes`, {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function signClinicalNote(token: string, noteId: string): Promise<ClinicalNote> {
  return apiRequest<ClinicalNote>(`/api/patients/notes/${encodeURIComponent(noteId)}/sign`, {
    method: 'POST',
    token,
  });
}

export async function addNoteAddendum(
  token: string,
  noteId: string,
  content: string,
): Promise<ClinicalNoteAddendum> {
  return apiRequest<ClinicalNoteAddendum>(`/api/patients/notes/${encodeURIComponent(noteId)}/addenda`, {
    method: 'POST',
    token,
    body: JSON.stringify({ content }),
  });
}

export async function addImmunization(
  token: string,
  patientId: string,
  input: any,
): Promise<ImmunizationRecord> {
  return apiRequest<ImmunizationRecord>(`/api/patients/${encodeURIComponent(patientId)}/immunizations`, {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function addPastHistory(
  token: string,
  patientId: string,
  input: any,
): Promise<PastHistoryItem> {
  return apiRequest<PastHistoryItem>(`/api/patients/${encodeURIComponent(patientId)}/past-history`, {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function addCareAlert(
  token: string,
  patientId: string,
  input: any,
): Promise<CareAlert> {
  return apiRequest<CareAlert>(`/api/patients/${encodeURIComponent(patientId)}/care-alerts`, {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function breakGlassAccess(
  token: string,
  patientId: string,
  reason: string,
  section?: string,
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/api/patients/${encodeURIComponent(patientId)}/break-glass`, {
    method: 'POST',
    token,
    body: JSON.stringify({ reason, section }),
  });
}
