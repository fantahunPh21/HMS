import type { HospitalSettings, UpdateHospitalSettingsInput } from '@hms/shared';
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
