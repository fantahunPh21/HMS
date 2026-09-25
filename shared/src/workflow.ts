/**
 * Hospital Management System Workflow Enums and State Transitions
 * per docs/WORKFLOW_DESIGN.md
 */

/**
 * Encounter State Model:
 * Registered → Triaged → In Consultation → Orders Placed → Results Pending →
 * Results Released → Results Reviewed → Admitted / Observation → Ready for Discharge → Billed → Closed
 */
export const ENCOUNTER_STATUSES = [
  'registered',
  'waiting', // Alias for registered/checked-in
  'triaged',
  'in_consultation',
  'orders_placed',
  'results_pending',
  'results_released',
  'results_reviewed',
  'admitted',
  'ready_for_discharge',
  'billed',
  'closed',
  'completed', // Alias for closed/completed consultation
] as const;

export type EncounterStatus = (typeof ENCOUNTER_STATUSES)[number];

/**
 * Lab Order Lifecycle:
 * Ordered → Payment Cleared → Sample Collected → Received in Lab → In Progress → Result Entered → Verified/Released → Reviewed by Doctor
 */
export const LAB_ORDER_STATUSES = [
  'ordered',
  'payment_cleared',
  'sample_collected',
  'received_in_lab',
  'in_progress',
  'result_entered',
  'resulted', // Alias for result_entered
  'verified',
  'reviewed',
  'rejected',
] as const;

export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export const ORDER_PRIORITIES = ['routine', 'urgent', 'stat'] as const;
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

export interface TaskClaimLock {
  claimed_by: string | null;
  claimed_by_name?: string | null;
  claimed_at: string | null;
}
