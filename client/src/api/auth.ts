import type { Role } from '@hms/shared';
import { apiRequest } from '../lib/api';
import type { AuthSession } from '../auth/AuthContext';

interface LoginResponse {
  token: string;
  staff: { id: string; staffId: string; name: string; role: Role };
}

export async function login(staffId: string, pin: string): Promise<AuthSession> {
  const res = await apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: { staff_id: staffId, pin },
  });

  return {
    token: res.token,
    staffId: res.staff.staffId,
    name: res.staff.name,
    role: res.staff.role,
  };
}
