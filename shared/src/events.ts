/**
 * Outbox Event Catalog for Event-Driven Module Continuity
 */

export const OUTBOX_EVENT_TYPES = [
  'patient.registered',
  'patient.merged',
  'encounter.checked_in',
  'triage.completed',
  'order.placed',
  'order.cancelled',
  'specimen.collected',
  'specimen.rejected',
  'result.released',
  'result.critical',
  'prescription.dispensed',
  'dose.administered',
  'admission.ordered',
  'admission.created',
  'bed.status_changed',
  'discharge.ordered',
  'discharge.cleared',
  'invoice.issued',
  'payment.received',
  'refund.approved',
  'period.closed',
] as const;

export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export interface OutboxEvent<T = Record<string, unknown>> {
  id: string;
  event_type: OutboxEventType;
  aggregate_type: string;
  aggregate_id: string;
  patient_id?: string | null;
  encounter_id?: string | null;
  correlation_id: string;
  payload: T;
  status: 'pending' | 'published' | 'failed';
  error?: string | null;
  created_at: string;
  processed_at?: string | null;
}

export interface EmitEventInput<T = Record<string, unknown>> {
  event_type: OutboxEventType;
  aggregate_type: string;
  aggregate_id: string;
  patient_id?: string | null;
  encounter_id?: string | null;
  correlation_id?: string;
  payload: T;
}
