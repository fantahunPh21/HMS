import { describe, expect, it } from 'vitest';
import type { TaskRecord } from '@hms/shared';
import { evaluateClosureGates } from './taskGates.js';

describe('evaluateClosureGates', () => {
  const dummyTask: TaskRecord = {
    id: 't-1',
    task_number: 'HMS-TSK-2026-00001',
    type: 'acknowledge_critical_value',
    title: 'Critical Potassium 6.8',
    patient_id: 'p-1',
    owner_role: 'Doctor',
    priority: 'stat_critical',
    status: 'open',
    is_blocking_closure: true,
    created_at: new Date().toISOString(),
  };

  it('blocks closure when open blocking tasks exist', () => {
    const result = evaluateClosureGates([dummyTask]);
    expect(result.canClose).toBe(false);
    expect(result.blockingTasksCount).toBe(1);
    expect(result.reason).toContain('Critical Potassium 6.8');
  });

  it('permits closure when all blocking tasks are completed or cancelled', () => {
    const completedTask: TaskRecord = { ...dummyTask, status: 'completed' };
    const result = evaluateClosureGates([completedTask]);
    expect(result.canClose).toBe(true);
    expect(result.blockingTasksCount).toBe(0);
  });

  it('permits closure when only non-blocking tasks are open', () => {
    const nonBlockingTask: TaskRecord = {
      ...dummyTask,
      type: 'follow_up_deferred_result',
      is_blocking_closure: false,
      status: 'open',
    };
    const result = evaluateClosureGates([nonBlockingTask]);
    expect(result.canClose).toBe(true);
    expect(result.blockingTasksCount).toBe(0);
  });
});
