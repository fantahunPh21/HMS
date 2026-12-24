import type { SyncAction, SyncTableName } from '@hms/shared';
import { db, type LocalInvoice, type LocalOpdVisit, type LocalPatient, type LocalPrescription } from './db';
import { triggerSync } from './syncEngine';

function dexieTableFor(table: SyncTableName) {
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

/**
 * Writes/patches the local record and enqueues a sync entry in one Dexie
 * transaction, then returns — never blocks on the network (guide Section 7).
 * If `author.token` is given and the browser is currently online, a sync push is
 * kicked off in the background right away, without waiting for it here.
 */
export async function queueWrite(
  table: SyncTableName,
  action: SyncAction,
  recordId: string,
  payload: unknown,
  applyLocally: () => Promise<void>,
  author: { staffId: string; token?: string },
): Promise<void> {
  await db.transaction('rw', [dexieTableFor(table), db.syncQueue], async () => {
    await applyLocally();
    await db.syncQueue.add({
      table,
      action,
      recordId,
      payload,
      queuedAt: new Date().toISOString(),
      status: 'pending',
      authorStaffId: author.staffId,
    });
  });

  const { token, staffId } = author;
  if (token && navigator.onLine) {
    void triggerSync({ token, staffId });
  }
}

export type { LocalPatient, LocalOpdVisit, LocalPrescription, LocalInvoice };
