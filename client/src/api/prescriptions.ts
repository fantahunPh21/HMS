import { apiRequest } from '../lib/api';

export interface PrescriptionItem {
  item_code: string;
  qty: number;
  dose: string;
}

/** Matches server/src/modules/prescriptions/service.ts's rows exactly. */
export interface Prescription {
  id: string;
  rx_id: string;
  visit_id: string | null;
  admission_id: string | null;
  items: PrescriptionItem[];
  dispensed_by: string | null;
  status: 'pending' | 'dispensed';
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreatePrescriptionInput {
  visit_id?: string;
  admission_id?: string;
  items: PrescriptionItem[];
}

export interface Shortage {
  item_code: string;
  requested: number;
  available: number;
}

export async function listPrescriptions(token: string, status?: string): Promise<Prescription[]> {
  const params = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<Prescription[]>(`/api/prescriptions${params}`, { token });
}

export async function createPrescription(
  token: string,
  input: CreatePrescriptionInput,
): Promise<Prescription> {
  return apiRequest<Prescription>('/api/prescriptions', { method: 'POST', body: input, token });
}

export async function dispensePrescription(token: string, id: string): Promise<Prescription> {
  return apiRequest<Prescription>(`/api/prescriptions/${id}/dispense`, {
    method: 'PATCH',
    token,
  });
}
