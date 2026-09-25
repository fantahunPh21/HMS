import type { Role } from './roles.js';

export const TASK_TYPES = [
  'review_lab_result',
  'acknowledge_critical_value',
  'recollect_sample',
  'dispense_prescription',
  'administer_mar_dose',
  'clear_discharge_financial',
  'clear_discharge_clinical',
  'approve_discount',
  'approve_refund',
  'follow_up_deferred_result',
  'reconcile_cashier_shift',
  'clean_vacated_bed',
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export type TaskPriority = 'routine' | 'urgent' | 'stat_critical';

export type TaskStatus = 'open' | 'claimed' | 'completed' | 'cancelled' | 'escalated';

export interface TaskRecord {
  id: string;
  task_number: string;
  type: TaskType;
  title: string;
  patient_id: string;
  patient_name?: string | null;
  mrn?: string | null;
  encounter_id?: string | null;
  order_id?: string | null;
  owner_role: Role | 'Any';
  assigned_to?: string | null;
  assigned_staff_name?: string | null;
  priority: TaskPriority;
  due_at?: string | null;
  status: TaskStatus;
  escalated_to_role?: Role | null;
  escalated_at?: string | null;
  is_blocking_closure: boolean;
  resolution_notes?: string | null;
  payload?: Record<string, unknown> | null;
  created_at: string;
  completed_at?: string | null;
}

export interface CreateTaskInput {
  type: TaskType;
  title: string;
  patient_id: string;
  encounter_id?: string | null;
  order_id?: string | null;
  owner_role: Role | 'Any';
  assigned_to?: string | null;
  priority?: TaskPriority;
  due_at?: string | null;
  is_blocking_closure?: boolean;
  payload?: Record<string, unknown>;
}

export interface TaskClosureGateCheckResult {
  canClose: boolean;
  blockingTasksCount: number;
  blockingTasks: TaskRecord[];
  reason?: string;
}
