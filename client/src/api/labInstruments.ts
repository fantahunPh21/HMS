import { apiRequest } from '../lib/api';
import type {
  InstrumentRecord,
  TestInstrumentMapping,
  QcMaterial,
  QcRun,
  SpecimenTrackingRecord,
  SpecimenEventLog,
  InstrumentReagentLot,
  InstrumentMaintenanceLog,
  MicrobiologyCulture,
  InstrumentStatus,
  SpecimenChainEvent,
  CultureStage,
  AstSusceptibility,
} from '@hms/shared';

export interface ExtendedInstrument extends InstrumentRecord {
  mapped_tests: TestInstrumentMapping[];
  active_reagents: InstrumentReagentLot[];
}

export async function listInstruments(token: string): Promise<ExtendedInstrument[]> {
  return apiRequest<ExtendedInstrument[]>('/api/lab-instruments/instruments', { token });
}

export async function updateInstrumentStatus(
  token: string,
  id: string,
  status: InstrumentStatus,
): Promise<InstrumentRecord> {
  return apiRequest<InstrumentRecord>(`/api/lab-instruments/instruments/${id}/status`, {
    method: 'PATCH',
    token,
    body: { status },
  });
}

export async function listTestMappings(
  token: string,
  testType?: string,
): Promise<Array<TestInstrumentMapping & { instrument_name: string; instrument_status: string; bench_location: string }>> {
  const url = testType
    ? `/api/lab-instruments/mappings?test_type=${encodeURIComponent(testType)}`
    : '/api/lab-instruments/mappings';
  return apiRequest(url, { token });
}

export async function listQcMaterials(token: string, instrumentId?: string): Promise<(QcMaterial & { instrument_name?: string })[]> {
  const url = instrumentId
    ? `/api/lab-instruments/qc/materials?instrument_id=${encodeURIComponent(instrumentId)}`
    : '/api/lab-instruments/qc/materials';
  return apiRequest<(QcMaterial & { instrument_name?: string })[]>(url, { token });
}

export async function listQcRuns(
  token: string,
  instrumentId?: string,
  testType?: string,
): Promise<Array<QcRun & { control_name: string; control_level: string; target_mean: number; target_sd: number; instrument_name: string; technician_name?: string; verifier_name?: string }>> {
  const params = new URLSearchParams();
  if (instrumentId) params.append('instrument_id', instrumentId);
  if (testType) params.append('test_type', testType);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/api/lab-instruments/qc/runs${q}`, { token });
}

export async function recordQcRun(
  token: string,
  data: { qc_material_id: string; observed_value: number; corrective_action?: string },
): Promise<QcRun> {
  return apiRequest<QcRun>('/api/lab-instruments/qc/runs', {
    method: 'POST',
    token,
    body: data,
  });
}

export async function signOffQcViolation(
  token: string,
  qcRunId: string,
  corrective_action: string,
): Promise<QcRun> {
  return apiRequest<QcRun>(`/api/lab-instruments/qc/runs/${qcRunId}/sign-off`, {
    method: 'PATCH',
    token,
    body: { corrective_action },
  });
}

export async function getSpecimen(token: string, specimenId: string): Promise<SpecimenTrackingRecord> {
  return apiRequest<SpecimenTrackingRecord>(`/api/lab-instruments/specimens/${encodeURIComponent(specimenId)}`, { token });
}

export async function logSpecimenEvent(
  token: string,
  specimenId: string,
  data: { event: SpecimenChainEvent; location?: string; notes?: string },
): Promise<SpecimenEventLog> {
  return apiRequest<SpecimenEventLog>(`/api/lab-instruments/specimens/${encodeURIComponent(specimenId)}/events`, {
    method: 'POST',
    token,
    body: data,
  });
}

export async function updateSpecimenStorage(
  token: string,
  specimenId: string,
  data: { rack_id: string; rack_position: string; storage_location: string },
): Promise<SpecimenTrackingRecord> {
  return apiRequest<SpecimenTrackingRecord>(`/api/lab-instruments/specimens/${encodeURIComponent(specimenId)}/storage`, {
    method: 'POST',
    token,
    body: data,
  });
}

export async function getMicrobiologyCulture(token: string, orderId: string): Promise<MicrobiologyCulture | null> {
  return apiRequest<MicrobiologyCulture | null>(`/api/lab-instruments/microbiology/${encodeURIComponent(orderId)}`, { token });
}

export async function saveMicrobiologyCulture(
  token: string,
  orderId: string,
  data: {
    stage: CultureStage;
    organism_identified?: string;
    colony_count?: string;
    preliminary_report?: string;
    final_report?: string;
    sensitivities?: Array<{ antibiotic: string; mic_value?: string; susceptibility: AstSusceptibility }>;
  },
): Promise<MicrobiologyCulture> {
  return apiRequest<MicrobiologyCulture>(`/api/lab-instruments/microbiology/${encodeURIComponent(orderId)}`, {
    method: 'POST',
    token,
    body: data,
  });
}

export async function listMaintenanceLogs(
  token: string,
  instrumentId?: string,
): Promise<Array<InstrumentMaintenanceLog & { instrument_name: string; technician_name: string }>> {
  const url = instrumentId
    ? `/api/lab-instruments/maintenance?instrument_id=${encodeURIComponent(instrumentId)}`
    : '/api/lab-instruments/maintenance';
  return apiRequest(url, { token });
}

export async function logMaintenanceTask(
  token: string,
  data: {
    instrument_id: string;
    task_type: 'daily' | 'weekly' | 'monthly' | 'calibration' | 'breakdown';
    task_name: string;
    status: 'passed' | 'failed' | 'in_progress';
    notes?: string;
  },
): Promise<InstrumentMaintenanceLog> {
  return apiRequest<InstrumentMaintenanceLog>('/api/lab-instruments/maintenance', {
    method: 'POST',
    token,
    body: data,
  });
}

export interface IngestResult {
  message: string;
  extracted: { specimen_barcode?: string; test_code?: string; result_value?: string };
}

export async function ingestInterfaceMessage(
  token: string,
  data: { instrument_id: string; raw_payload: string; protocol?: string },
): Promise<IngestResult> {
  return apiRequest<IngestResult>('/api/lab-instruments/interface/ingest', {
    method: 'POST',
    token,
    body: data,
  });
}
