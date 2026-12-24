/**
 * Shared shape for a syncable record, per the guide's Section 7 (Offline-First
 * & Sync Implementation): every record carries a version/timestamp so the sync
 * endpoint can apply last-write-wins for routine edits and flag true conflicts
 * for manual review. Field names match the server's Postgres rows exactly
 * (snake_case) — local Dexie records are typed as the real API response
 * shapes (see client/src/api/*.ts), not a separate camelCase mirror.
 */
export interface SyncableRecord {
  id: string;
  version: number;
  updated_at: string; // ISO 8601
  is_deleted?: boolean;
}

export type SyncTableName = 'patients' | 'opd_visits' | 'prescriptions' | 'invoices';

/** Per-table action a queued entry can represent. */
export type SyncAction = 'create' | 'vitals' | 'consultation' | 'dispense' | 'pay' | 'update_amount';

/** One locally-queued change awaiting push to the server. */
export interface SyncPushEntry {
  table: SyncTableName;
  action: SyncAction;
  /** The affected record's id — always client-known (generated locally for `create`, already-synced for updates). */
  recordId: string;
  /** Action-specific payload, e.g. CreatePatientInput for a patients `create`, Vitals for an opd_visits `vitals`. */
  payload: unknown;
  /** Staff ID of whoever made the change. The server refuses a push made under anyone else's token. */
  authorStaffId?: string;
}

export interface SyncPushRequest {
  entries: SyncPushEntry[];
}

export type SyncApplyStatus = 'applied' | 'conflict' | 'rejected' | 'retry';

export interface SyncApplyResult {
  table: SyncTableName;
  recordId: string;
  status: SyncApplyStatus;
  /** Present when status is 'applied': the full server record, including any server-assigned fields (MRN, computed amount, etc.). */
  record?: unknown;
  /** Present when status is 'conflict' or 'rejected'. */
  reason?: string;
}

export interface SyncPushResponse {
  results: SyncApplyResult[];
}
