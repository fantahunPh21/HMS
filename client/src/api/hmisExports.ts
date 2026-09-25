import type {
  CreateHmisExportInput,
  CreateHmisExportResult,
  HmisExportRecord,
  HmisSummaryData,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export type {
  CreateHmisExportInput,
  CreateHmisExportResult,
  HmisExportRecord,
  HmisSummaryData,
};

export async function getHmisPreview(
  token: string,
  period: string,
): Promise<HmisSummaryData> {
  return apiRequest<HmisSummaryData>(
    `/api/hmis-exports/preview?period=${encodeURIComponent(period)}`,
    { token },
  );
}

export async function listHmisExports(token: string): Promise<HmisExportRecord[]> {
  return apiRequest<HmisExportRecord[]>('/api/hmis-exports', { token });
}

export async function createHmisExport(
  token: string,
  input: CreateHmisExportInput,
): Promise<CreateHmisExportResult> {
  return apiRequest<CreateHmisExportResult>('/api/hmis-exports', {
    method: 'POST',
    body: input,
    token,
  });
}

export async function approveHmisExport(
  token: string,
  id: string,
): Promise<HmisExportRecord> {
  return apiRequest<HmisExportRecord>(`/api/hmis-exports/${id}/approve`, {
    method: 'POST',
    token,
  });
}

export async function getHmisExport(
  token: string,
  id: string,
): Promise<HmisExportRecord> {
  return apiRequest<HmisExportRecord>(`/api/hmis-exports/${id}`, { token });
}
