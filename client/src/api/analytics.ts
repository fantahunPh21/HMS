import type { HospitalAnalyticsDashboard } from '@hms/shared';
import { apiRequest } from '../lib/api';

export type { HospitalAnalyticsDashboard };

export async function getHospitalAnalytics(token: string): Promise<HospitalAnalyticsDashboard> {
  return apiRequest<HospitalAnalyticsDashboard>('/api/analytics/dashboard', { token });
}
