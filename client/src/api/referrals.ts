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
