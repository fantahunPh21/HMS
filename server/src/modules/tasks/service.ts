import type { Knex } from 'knex';
import type {
  CreateTaskInput,
  TaskClosureGateCheckResult,
  TaskRecord,
  TaskStatus,
} from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export const tasksService = {
  async createTask(input: CreateTaskInput, trx?: Knex.Transaction): Promise<TaskRecord> {
    const executor = trx || db;
    const taskNumber = await generateNextDocumentId('TSK');

    const [task] = await executor('tasks')
      .insert({
        task_number: taskNumber,
        type: input.type,
        title: input.title,
        patient_id: input.patient_id,
        encounter_id: input.encounter_id || null,
        order_id: input.order_id || null,
        owner_role: input.owner_role,
        assigned_to: input.assigned_to || null,
        priority: input.priority || 'routine',
        due_at: input.due_at || null,
        status: 'open',
        is_blocking_closure: input.is_blocking_closure ?? false,
        payload: input.payload ? JSON.stringify(input.payload) : null,
      })
      .returning('*');

    return task;
  },

  async listTasks(filters?: {
    patientId?: string;
    encounterId?: string;
    role?: string;
    assignedTo?: string;
    status?: string;
  }): Promise<TaskRecord[]> {
    let query = db('tasks')
      .leftJoin('patients', 'tasks.patient_id', 'patients.id')
      .leftJoin('staff', 'tasks.assigned_to', 'staff.id')
      .select(
        'tasks.*',
        'patients.full_name as patient_name',
        'patients.mrn',
        'staff.name as assigned_staff_name',
      );

    if (filters?.patientId) query = query.where('tasks.patient_id', filters.patientId);
    if (filters?.encounterId) query = query.where('tasks.encounter_id', filters.encounterId);
    if (filters?.role && filters.role !== 'Admin') query = query.where((qb) => qb.where('tasks.owner_role', filters.role).orWhere('tasks.owner_role', 'Any'));
    if (filters?.assignedTo) query = query.where('tasks.assigned_to', filters.assignedTo);
    if (filters?.status) query = query.where('tasks.status', filters.status);

    const tasks = await query.orderBy('tasks.created_at', 'desc');
    return tasks;
  },

  async claimTask(taskId: string, staffId: string): Promise<TaskRecord> {
    const [updated] = await db('tasks')
      .where('id', taskId)
      .orWhere('task_number', taskId)
      .update({
        assigned_to: staffId,
        status: 'claimed',
        updated_at: db.fn.now(),
      })
      .returning('*');

    if (!updated) throw new Error(`Task ${taskId} not found`);
    return updated;
  },

  async completeTask(
    taskId: string,
    staffId: string,
    notes?: string,
    trx?: Knex.Transaction,
  ): Promise<TaskRecord> {
    const executor = trx || db;
    const [updated] = await executor('tasks')
      .where('id', taskId)
      .orWhere('task_number', taskId)
      .update({
        status: 'completed',
        resolution_notes: notes || null,
        completed_at: executor.fn.now(),
        updated_at: executor.fn.now(),
      })
      .returning('*');

    if (!updated) throw new Error(`Task ${taskId} not found`);

    await recordAuditLog(
      { userId: staffId, tableName: 'tasks', recordId: updated.id, action: 'update' },
      trx,
    );

    return updated;
  },

  async checkClosureGates(encounterId: string): Promise<TaskClosureGateCheckResult> {
    const blockingTasks = await db('tasks')
      .where('encounter_id', encounterId)
      .andWhere('is_blocking_closure', true)
      .whereNotIn('status', ['completed', 'cancelled'])
      .select('*');

    if (blockingTasks.length > 0) {
      const reasons = blockingTasks.map((t) => t.title).join(', ');
      return {
        canClose: false,
        blockingTasksCount: blockingTasks.length,
        blockingTasks,
        reason: `Encounter cannot be closed. Outstanding blocking tasks: ${reasons}`,
      };
    }

    return {
      canClose: true,
      blockingTasksCount: 0,
      blockingTasks: [],
    };
  },
};
