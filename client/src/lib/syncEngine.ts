import type { SyncApplyResult, SyncPushEntry, SyncPushRequest, SyncPushResponse } from '@hms/shared';
import { apiRequest } from './api';
import { db, type SyncQueueEntry } from './db';

function dexieTableFor(table: SyncPushEntry['table']) {
  switch (table) {
    case 'patients':
      return db.patients;
    case 'opd_visits':
      return db.opdVisits;
    case 'prescriptions':
      return db.prescriptions;
    case 'invoices':
      return db.invoices;
  }
}

async function applyResult(entry: SyncQueueEntry, result: SyncApplyResult): Promise<void> {
  if (result.status === 'applied') {
    if (result.record) {
      await dexieTableFor(entry.table).update(entry.recordId, result.record as object);
    }
    await db.syncQueue.delete(entry.queueId!);
    return;
  }

  // conflict/rejected — keep the entry visible for manual review, never auto-retried.
  await db.syncQueue.update(entry.queueId!, { status: result.status, lastError: result.reason });
}

let isSyncing = false;

/**
 * Drains pending queue entries in order and pushes them to `/api/sync`.
 * Safe to call opportunistically (mount, `online` event, a periodic timer,
 * right after queuing a new write) — a concurrent call while one is already
 * running is a no-op.
 */
export async function triggerSync(token: string): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;

  try {
    const pending = await db.syncQueue.where('status').equals('pending').sortBy('queueId');
    if (pending.length === 0) return;

    const body: SyncPushRequest = {
      entries: pending.map((entry) => ({
        table: entry.table,
        action: entry.action,
        recordId: entry.recordId,
        payload: entry.payload,
      })),
    };

    const response = await apiRequest<SyncPushResponse>('/api/sync', {
      method: 'POST',
      body,
      token,
    });

    for (let i = 0; i < pending.length; i++) {
      await applyResult(pending[i]!, response.results[i]!);
    }
  } catch {
    // Network/server error — leave the queue untouched, the next trigger
    // (reconnect, timer, next write) will retry the same entries.
  } finally {
    isSyncing = false;
  }
}
