import type { NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import { db } from '../db/knex.js';

export type AuditAction = 'create' | 'update' | 'delete';

/**
 * Writes one audit_log row, per the guide's Section 8 requirement: an entry
 * on every create/update/delete of a clinical or financial record.
 *
 * This is called explicitly from a module's service after a mutation
 * succeeds (not as blanket route middleware), so it can record the actual
 * table/record id/action rather than guessing from the HTTP verb.
 *
 * Pass the same `trx` the service used for its write (accepts a plain
 * `db` too) so the audit entry commits or rolls back atomically with the
 * write it's describing — a failed audit insert must not leave the
 * primary write committed with no record of who made it, and must not
 * report success to the caller for a write that got rolled back.
 */
export async function recordAuditLog(
  params: {
    userId: string;
    tableName: string;
    recordId: string;
    action: AuditAction;
  },
  executor: Knex | Knex.Transaction = db,
): Promise<void> {
  await executor('audit_log').insert({
    user_id: params.userId,
    table_name: params.tableName,
    record_id: params.recordId,
    action: params.action,
    timestamp: new Date(),
  });
}

/**
 * Express error-boundary-friendly wrapper for routes that need to record an
 * audit entry after a successful mutation. Left as an explicit stub — real
 * modules should call `recordAuditLog` directly from their service layer
 * once the module's create/update/delete logic exists.
 */
export function auditLogPlaceholder(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
