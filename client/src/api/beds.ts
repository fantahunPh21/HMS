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
