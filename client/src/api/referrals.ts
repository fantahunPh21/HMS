import type {
  CreateReferralInput,
  Referral,
  ReferralDirection,
  ReferralStatus,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export type { CreateReferralInput, Referral, ReferralDirection, ReferralStatus };

export interface ListReferralsFilters {
  direction?: ReferralDirection;
  status?: ReferralStatus;
  patient_id?: string;
}

export async function listReferrals(
  token: string,
  filters?: ListReferralsFilters,
): Promise<Referral[]> {
  const params = new URLSearchParams();
  if (filters?.direction) params.set('direction', filters.direction);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.patient_id) params.set('patient_id', filters.patient_id);
  const qs = params.toString();
  return apiRequest<Referral[]>(`/api/referrals${qs ? `?${qs}` : ''}`, { token });
}

export async function createReferral(
  token: string,
  input: CreateReferralInput,
): Promise<Referral> {
  return apiRequest<Referral>('/api/referrals', {
    method: 'POST',
    body: input,
    token,
  });
}

export async function getReferral(token: string, id: string): Promise<Referral> {
  return apiRequest<Referral>(`/api/referrals/${id}`, { token });
}

export async function updateReferralStatus(
  token: string,
  id: string,
  status: ReferralStatus,
): Promise<Referral> {
  return apiRequest<Referral>(`/api/referrals/${id}/status`, {
    method: 'PATCH',
    body: { status },
    token,
  });
}

export interface ReferralFacility {
  id: string;
  name: string;
  facility_type: string;
  phone: string | null;
  address: string | null;
  active: boolean;
}

export async function listReferralFacilities(token: string): Promise<ReferralFacility[]> {
  return apiRequest<ReferralFacility[]>('/api/referrals/facilities', { token });
}

export async function createReferralFacility(
  token: string,
  input: { name: string; facility_type?: string; phone?: string; address?: string },
): Promise<ReferralFacility> {
  return apiRequest<ReferralFacility>('/api/referrals/facilities', {
    method: 'POST',
    body: input,
    token,
  });
}

export async function updateReferralFacility(
  token: string,
  id: string,
  patch: { name?: string; facility_type?: string; phone?: string | null; address?: string | null; active?: boolean },
): Promise<ReferralFacility> {
  return apiRequest<ReferralFacility>(`/api/referrals/facilities/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: patch,
    token,
  });
}

export async function deleteReferralFacility(token: string, id: string): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>(`/api/referrals/facilities/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}
