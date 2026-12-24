import type {
  HospitalSettings,
  ServiceFee,
  ServiceFeeCategory,
  UpdateHospitalSettingsInput,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export async function getSettings(token?: string): Promise<HospitalSettings> {
  return apiRequest<HospitalSettings>('/api/settings', { token });
}

export async function updateSettings(
  token: string,
  input: UpdateHospitalSettingsInput,
): Promise<HospitalSettings> {
  return apiRequest<HospitalSettings>('/api/settings', {
    method: 'PATCH',
    body: input,
    token,
  });
}

export async function listServiceFees(token: string): Promise<ServiceFee[]> {
  return apiRequest<ServiceFee[]>('/api/settings/fees', { token });
}

export async function createServiceFee(
  token: string,
  input: { service_code: string; service_name: string; category: ServiceFeeCategory; unit_price: number },
): Promise<ServiceFee> {
  return apiRequest<ServiceFee>('/api/settings/fees', {
    method: 'POST',
    body: input,
    token,
  });
}

export async function updateServiceFee(
  token: string,
  id: string,
  patch: Partial<Pick<ServiceFee, 'service_code' | 'service_name' | 'category' | 'unit_price' | 'active'>>,
): Promise<ServiceFee> {
  return apiRequest<ServiceFee>(`/api/settings/fees/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: patch,
    token,
  });
}

export async function deleteServiceFee(token: string, id: string): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>(`/api/settings/fees/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}
