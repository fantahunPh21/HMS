import Dexie, { type EntityTable } from 'dexie';
import type { SyncAction, SyncApplyStatus, SyncTableName } from '@hms/shared';
import type { Patient } from '../api/patients';
import type { OpdVisit } from '../api/opdVisits';
import type { Prescription } from '../api/prescriptions';
import type { Invoice } from '../api/invoices';

/**
 * Local-first data layer (guide Section 2/7): every module writes here
 * first, so Registration/OPD/Pharmacy/Billing keep working through an
 * outage. A background sync process (src/lib/syncEngine.ts) drains
 * `syncQueue` to the server's `/api/sync` endpoint whenever connectivity
 * is detected.
 *
 * Local record shapes match the server's response types exactly (reused
 * directly from client/src/api/*.ts) with the human-readable code relaxed
 * to nullable — `null` means "created locally, not yet assigned by sync".
 */

export type LocalPatient = Omit<Patient, 'mrn'> & { mrn: string | null };
export type LocalOpdVisit = Omit<OpdVisit, 'visit_id'> & { visit_id: string | null };
export type LocalPrescription = Omit<Prescription, 'rx_id'> & { rx_id: string | null };
export type LocalInvoice = Omit<Invoice, 'invoice_id'> & {
  invoice_id: string | null;
  sync_status?: 'pending' | 'synced';
};

export interface SyncQueueEntry {
  queueId?: number;
  table: SyncTableName;
  action: SyncAction;
  recordId: string;
  payload: unknown;
  queuedAt: string;
  /** Who made the change. Missing only on entries queued before this was recorded. */
  authorStaffId?: string;
  status: SyncApplyStatus | 'pending';
  lastError?: string;
}

class HmsDatabase extends Dexie {
  patients!: EntityTable<LocalPatient, 'id'>;
  opdVisits!: EntityTable<LocalOpdVisit, 'id'>;
  prescriptions!: EntityTable<LocalPrescription, 'id'>;
  invoices!: EntityTable<LocalInvoice, 'id'>;
  syncQueue!: EntityTable<SyncQueueEntry, 'queueId'>;

  constructor() {
    super('hms');
    this.version(1).stores({
      patients: 'id, mrn, updated_at',
      opdVisits: 'id, visit_id, patient_id, updated_at',
      prescriptions: 'id, rx_id, visit_id, admission_id, updated_at',
      invoices: 'id, invoice_id, patient_id, updated_at',
      syncQueue: '++queueId, table, status, queuedAt',
    });
  }
}

export const db = new HmsDatabase();
