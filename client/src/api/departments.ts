import type { DepartmentType } from '@hms/shared';
import { apiRequest } from '../lib/api';

export interface Department {
  id: string;
  name: string;
  type: DepartmentType;
  created_at?: string;
}

export async function listDepartments(token: string): Promise<Department[]> {
  return apiRequest<Department[]>('/api/departments', { token });
}

export async function createDepartment(
  token: string,
  input: { name: string; type: DepartmentType },
): Promise<Department> {
  return apiRequest<Department>('/api/departments', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function updateDepartment(
  token: string,
  id: string,
  patch: { name?: string; type?: DepartmentType },
): Promise<Department> {
  return apiRequest<Department>(`/api/departments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}
