import type { TaskClosureGateCheckResult, TaskRecord } from '@hms/shared';

export function evaluateClosureGates(tasks: TaskRecord[]): TaskClosureGateCheckResult {
  const blockingTasks = tasks.filter(
    (t) => t.is_blocking_closure && t.status !== 'completed' && t.status !== 'cancelled',
  );

  if (blockingTasks.length > 0) {
    const descriptions = blockingTasks.map((t) => `${t.title} (${t.type})`).join(', ');
    return {
      canClose: false,
      blockingTasksCount: blockingTasks.length,
      blockingTasks,
      reason: `Cannot close encounter. Outstanding blocking tasks: ${descriptions}`,
    };
  }

  return {
    canClose: true,
    blockingTasksCount: 0,
    blockingTasks: [],
  };
}
