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
      await dexieTableFor(entry.table).update(entry.recordId, {
        ...(result.record as object),
        ...(entry.table === 'invoices' ? { sync_status: 'synced' } : {}),
      });
    } else if (entry.table === 'invoices') {
      await db.invoices.update(entry.recordId, { sync_status: 'synced' });
    }
    await db.syncQueue.delete(entry.queueId!);
    return;
  }

  // Temporary server trouble: stays pending for the next trigger.
  if (result.status === 'retry') return;

  // conflict/rejected — keep the entry visible for manual review, never auto-retried.
  await db.syncQueue.update(entry.queueId!, { status: result.status, lastError: result.reason });
}

/**
 * Picks the pending entries this user may push. Another user's entries wait
 * until they sign in, and so does anything that depends on a waiting record.
 */
async function selectOwnEntries(staffId: string): Promise<SyncQueueEntry[]> {
  const pending = await db.syncQueue.where('status').equals('pending').sortBy('queueId');
  const waiting = new Set<string>();
  const own: SyncQueueEntry[] = [];

  for (const entry of pending) {
    if (!entry.authorStaffId) {
      // Never guess an author: keep it for manual review.
      await db.syncQueue.update(entry.queueId!, {
        status: 'rejected',
        lastError: 'No recorded author; review and re-enter this change',
      });
      waiting.add(entry.recordId);
      continue;
    }
    const payload = JSON.stringify(entry.payload) ?? '';
    const dependsOnWaiting =
      waiting.has(entry.recordId) || [...waiting].some((id) => payload.includes(`"${id}"`));
    if (entry.authorStaffId !== staffId || dependsOnWaiting) {
      waiting.add(entry.recordId);
      continue;
    }
    own.push(entry);
  }
  return own;
}

let isSyncing = false;

/**
 * Drains pending queue entries in order and pushes them to `/api/sync`.
 * Safe to call opportunistically (mount, `online` event, a periodic timer,
 * right after queuing a new write) — a concurrent call while one is already
 * running is a no-op.
 */
export async function triggerSync({
  token,
  staffId,
}: {
  token: string;
  staffId: string;
}): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;

  try {
    const pending = await selectOwnEntries(staffId);
    if (pending.length === 0) return;

    const body: SyncPushRequest = {
      entries: pending.map((entry) => ({
        table: entry.table,
        action: entry.action,
        recordId: entry.recordId,
        payload: entry.payload,
        authorStaffId: entry.authorStaffId,
      })),
    };

    const response = await apiRequest<SyncPushResponse>('/api/sync', {
      method: 'POST',
      body,
      token,
    });

    for (let i = 0; i < pending.length; i++) {
      const result = response.results?.[i];
      if (!result) continue;
      await applyResult(pending[i]!, result);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hms:sync-complete'));
    }
  } catch {
    // Network/server error — leave the queue untouched, the next trigger
    // (reconnect, timer, next write) will retry the same entries.
  } finally {
    isSyncing = false;
  }
}
