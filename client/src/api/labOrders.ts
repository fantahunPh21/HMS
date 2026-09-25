import { apiRequest } from '../lib/api';

/** Matches the joined row server/src/modules/labOrders/service.ts returns. */
export interface LabOrder {
  id: string;
  order_id: string;
  visit_id: string | null;
  admission_id: string | null;
  mrn: string | null;
  full_name: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  test_type: string;
  priority: 'routine' | 'urgent' | 'stat';
  reason?: string | null;
  status: 'ordered' | 'sample_collected' | 'resulted' | 'verified' | 'reviewed' | 'rejected';
  result: string | null;
  flagged: boolean;
  rejection_reason?: string | null;
  instrument_id?: string | null;
  instrument_name?: string | null;
  instrument_code?: string | null;
  method_name?: string | null;
  dilution_factor?: number | null;
  is_auto_verified?: boolean;
  is_rerun?: boolean;
  analyzer_flags?: string | null;
  delta_flag?: string | null;
  calculated_formula?: string | null;
  claimed_by?: string | null;
  claimed_at?: string | null;
  entered_by?: string | null;
  verified_by?: string | null;
  reviewed_by?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateLabOrderInput {
  visit_id?: string;
  admission_id?: string;
  test_type: string;
  priority?: 'routine' | 'urgent' | 'stat';
  reason?: string;
  instrument_id?: string;
  method_name?: string;
}

export interface EnterResultInput {
  result: string;
  flagged?: boolean;
  instrument_id?: string;
  method_name?: string;
  dilution_factor?: number;
  is_rerun?: boolean;
  analyzer_flags?: string;
  calculated_formula?: string;
}

export async function listLabOrders(token: string, status?: string): Promise<LabOrder[]> {
  const params = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<LabOrder[]>(`/api/lab-orders${params}`, { token });
}

export async function createLabOrder(token: string, input: CreateLabOrderInput): Promise<LabOrder> {
  return apiRequest<LabOrder>('/api/lab-orders', { method: 'POST', body: input, token });
}

export async function claimLabOrder(token: string, id: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/claim`, { method: 'PATCH', token });
}

export async function unclaimLabOrder(token: string, id: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/unclaim`, { method: 'PATCH', token });
}

export async function collectSample(token: string, id: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/collect`, { method: 'PATCH', token });
}

export async function rejectSample(token: string, id: string, reason: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/reject`, { method: 'PATCH', body: { reason }, token });
}

export async function enterResult(
  token: string,
  id: string,
  input: EnterResultInput,
): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/result`, { method: 'PATCH', body: input, token });
}

export async function verifyResult(token: string, id: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/verify`, { method: 'PATCH', token });
}

export async function reviewResult(token: string, id: string): Promise<LabOrder> {
  return apiRequest<LabOrder>(`/api/lab-orders/${id}/review`, { method: 'PATCH', token });
}
