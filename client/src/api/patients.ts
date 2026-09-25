import type {
  AllergyStatus,
  StructuredAllergy,
  NationalIdType,
  PhoneOwnerType,
  PatientStatus,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export interface Patient {
  id: string;
  mrn: string;
  first_name?: string | null;
  father_name?: string | null;
  grandfather_name?: string | null;
  full_name: string;
  full_name_amharic?: string | null;
  is_unidentified?: boolean;
  unidentified_identifier?: string | null;
  date_of_birth: string | null;
  dob_estimated?: boolean;
  ethiopian_dob?: string | null;
  sex: string | null;
  kebele: string | null;
  woreda: string | null;
  phone: string | null;
  phone_owner?: PhoneOwnerType;
  payer_category: string | null;
  allergy_status?: AllergyStatus;
  allergies_list?: StructuredAllergy[] | string;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_relationship?: string | null;
  national_id_type?: NationalIdType | null;
  national_id_number?: string | null;
  treatment_consent?: boolean;
  sms_consent?: boolean;
  is_confidential?: boolean;
  patient_status?: PatientStatus;
  alias_mrns?: string[] | string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface PatientSearchQuery {
  mrn?: string;
  name?: string;
  phone?: string;
  unmask?: boolean;
}

export interface CreatePatientInput {
  first_name?: string;
  father_name?: string;
  grandfather_name?: string;
  full_name?: string;
  full_name_amharic?: string;
  date_of_birth?: string;
  dob_estimated?: boolean;
  ethiopian_dob?: string;
  sex?: string;
  kebele?: string;
  woreda?: string;
  phone?: string;
  phone_owner?: PhoneOwnerType;
  payer_category?: string;
  allergy_status?: AllergyStatus;
  allergies_list?: StructuredAllergy[];
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relationship?: string;
  national_id_type?: NationalIdType;
  national_id_number?: string;
  treatment_consent?: boolean;
  sms_consent?: boolean;
  is_confidential?: boolean;
  override_duplicate_reason?: string;
}

export async function searchPatients(token: string, query: PatientSearchQuery): Promise<Patient[]> {
  const params = new URLSearchParams();
  if (query.mrn) params.set('mrn', query.mrn);
  if (query.name) params.set('name', query.name);
  if (query.phone) params.set('phone', query.phone);
  if (query.unmask) params.set('unmask', 'true');

  return apiRequest<Patient[]>(`/api/patients?${params.toString()}`, { token });
}

export async function checkDuplicatePatients(
  token: string,
  data: { full_name: string; phone?: string; date_of_birth?: string },
): Promise<{ matches: Patient[]; hasMatches: boolean }> {
  return apiRequest('/api/patients/check-duplicates', {
    method: 'POST',
    body: data,
    token,
  });
}

export async function createPatient(token: string, input: CreatePatientInput): Promise<Patient> {
  return apiRequest<Patient>('/api/patients', { method: 'POST', body: input, token });
}

export async function quickRegisterUnidentified(
  token: string,
  input: { sex?: 'male' | 'female' | 'unknown'; estimated_age?: number; location_found?: string },
): Promise<Patient> {
  return apiRequest<Patient>('/api/patients/quick-unidentified', { method: 'POST', body: input, token });
}

export async function mergePatients(
  token: string,
  data: { survivor_id: string; retired_id: string; reason: string },
): Promise<Patient> {
  return apiRequest<Patient>('/api/patients/merge', { method: 'POST', body: data, token });
}
