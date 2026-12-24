import type { BedStatus } from '@hms/shared';
import { apiRequest } from '../lib/api';

/** Matches the joined row server/src/modules/beds/service.ts returns. */
export interface Bed {
  id: string;
  bed_id: string;
  ward_id: string | null;
  ward_name: string | null;
  status: BedStatus;
  tier?: string | null;
  is_isolation?: boolean;
  admission_id: string | null;
  occupant_mrn: string | null;
  occupant_name: string | null;
}

export async function listWard(token: string): Promise<Bed[]> {
  return apiRequest<Bed[]>('/api/beds', { token });
}

export async function createBed(
  token: string,
  input: { bed_id: string; ward_id: string; tier?: string; is_isolation?: boolean },
): Promise<Bed> {
  return apiRequest<Bed>('/api/beds', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function updateBed(
  token: string,
  id: string,
  patch: {
    bed_id?: string;
    ward_id?: string;
    tier?: string;
    is_isolation?: boolean;
    status?: 'available' | 'needs_cleaning' | 'maintenance';
  },
): Promise<Bed> {
  return apiRequest<Bed>(`/api/beds/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function deleteBed(token: string, id: string): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>(`/api/beds/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}
