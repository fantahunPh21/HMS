import { isTransientError } from './transient.js';
import { Router } from 'express';
import type { Vitals, Permission, Role, SyncApplyResult, SyncPushEntry, SyncPushRequest, SyncPushResponse, SyncTableName } from '@hms/shared';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';
import { requireAuth } from '../src/middleware/auth.js';
import { db } from '../src/db/knex.js';
import { patientsService, type CreatePatientInput } from '../src/modules/patients/service.js';
import {
  opdVisitsService,
  type CheckInInput,
  type ConsultationInput,
} from '../src/modules/opdVisits/service.js';
import {
  prescriptionsService,
  AlreadyDispensedError,
  type CreatePrescriptionInput,
} from '../src/modules/prescriptions/service.js';
import { invoicesService, AlreadyPaidError, type CreateInvoiceInput } from '../src/modules/invoices/service.js';

/**
 * Offline-sync endpoint, per the guide's Section 7: pushes queued local
 * changes when connectivity returns. Dispatches straight into the same
 * service functions the REST routes call — MRN/RX/INV generation, stock
 * decrement, billing calculation, and audit logging behave identically
 * whether a write arrives live or through sync.
 *
 * "True conflict" is scoped to the two cases that actually exist across
 * Registration/OPD/Pharmacy/Billing: double-dispensing a prescription and
 * double-paying an invoice — both already guarded by AlreadyDispensedError/
 * AlreadyPaidError. Routine edits (vitals, consultation) use last-write-wins
 * with no conflict check, exactly as the guide names it.
 */
export const syncRouter = Router();

const ACTION_PERMISSIONS: Record<string, Permission> = {
  'patients:create': 'patient:write',
  'opd_visits:create': 'opd:visit:create',
  'opd_visits:vitals': 'opd:visit:vitals:update',
  'opd_visits:consultation': 'opd:visit:consultation:update',
  'prescriptions:create': 'prescription:create',
  'prescriptions:dispense': 'pharmacy:prescription:dispense',
  'invoices:create': 'billing:invoice:create',
  'invoices:update_amount': 'billing:invoice:update',
  'invoices:pay': 'billing:invoice:pay',
};

async function getRecordById(table: SyncTableName, id: string): Promise<unknown> {
  switch (table) {
    case 'patients':
      return patientsService.getById(id);
    case 'opd_visits':
      return opdVisitsService.getById(id);
    case 'prescriptions':
      return prescriptionsService.getById(id);
    case 'invoices':
      return invoicesService.getById(id);
  }
}

/**
 * Routes one entry to its service call, injecting the client-generated id
 * on `create` so the local and server copies stay the same row.
 */
async function dispatch(entry: SyncPushEntry, actorId: string): Promise<unknown> {
  switch (entry.table) {
    case 'patients':
      if (entry.action === 'create') {
        return patientsService.create(
          { ...(entry.payload as CreatePatientInput), id: entry.recordId },
          actorId,
        );
      }
      break;
    case 'opd_visits':
      if (entry.action === 'create') {
        return opdVisitsService.checkIn(
          { ...(entry.payload as CheckInInput), id: entry.recordId },
          actorId,
        );
      }
      if (entry.action === 'vitals') {
        return opdVisitsService.updateVitals(entry.recordId, entry.payload as Vitals, actorId);
      }
      if (entry.action === 'consultation') {
        // Offline, "start" and "complete" arrive as this one entry.
        const visit = await opdVisitsService.getById(entry.recordId);
        if (visit?.status === 'waiting_doctor') {
          await opdVisitsService.startConsultation(entry.recordId, actorId, 'Doctor');
        }
        return opdVisitsService.updateConsultation(
          entry.recordId,
          entry.payload as ConsultationInput,
          actorId,
        );
      }
      break;
    case 'prescriptions':
      if (entry.action === 'create') {
        return prescriptionsService.create(
          { ...(entry.payload as CreatePrescriptionInput), id: entry.recordId },
          actorId,
        );
      }
      if (entry.action === 'dispense') {
        return prescriptionsService.dispense(entry.recordId, actorId);
      }
      break;
    case 'invoices':
      if (entry.action === 'create') {
        return invoicesService.create(
          { ...(entry.payload as CreateInvoiceInput), id: entry.recordId },
          actorId,
        );
      }
      if (entry.action === 'update_amount') {
        const { amount, reason } = entry.payload as { amount: number; reason?: string };
        return invoicesService.updateAmount(entry.recordId, amount, actorId, reason);
      }
      if (entry.action === 'pay') {
        return invoicesService.pay(entry.recordId, actorId);
      }
      break;
  }
  throw new Error(`Unsupported action '${entry.action}' for table '${entry.table}'`);
}

async function applyEntry(entry: SyncPushEntry, actorId: string, role: Role): Promise<SyncApplyResult> {
  const permissionKey = `${entry.table}:${entry.action}`;
  const requiredPermission = ACTION_PERMISSIONS[permissionKey];

  if (!requiredPermission) {
    return {
      table: entry.table,
      recordId: entry.recordId,
      status: 'rejected',
      reason: `Unknown table/action: ${permissionKey}`,
    };
  }

  if (!DEFAULT_ROLE_PERMISSIONS[role].includes(requiredPermission)) {
    return {
      table: entry.table,
      recordId: entry.recordId,
      status: 'rejected',
      reason: `Missing permission: ${requiredPermission}`,
    };
  }

  try {
    if (entry.action === 'create') {
      const existing = await db(entry.table).where({ id: entry.recordId }).first();
      if (existing) {
        // Idempotent retry — a dropped connection after a successful create
        // shouldn't be treated as a failure when the client pushes it again.
        return {
          table: entry.table,
          recordId: entry.recordId,
          status: 'applied',
          record: await getRecordById(entry.table, entry.recordId),
        };
      }
    }

    const record = await dispatch(entry, actorId);
    if (!record) {
      return {
        table: entry.table,
        recordId: entry.recordId,
        status: 'rejected',
        reason: 'Record not found',
      };
    }
    return { table: entry.table, recordId: entry.recordId, status: 'applied', record };
  } catch (err) {
    if (err instanceof AlreadyDispensedError || err instanceof AlreadyPaidError) {
      return { table: entry.table, recordId: entry.recordId, status: 'conflict', reason: err.message };
    }
    if (isTransientError(err)) {
      return { table: entry.table, recordId: entry.recordId, status: 'retry' };
    }
    const reason = err instanceof Error ? err.message : 'Unknown error';
    return { table: entry.table, recordId: entry.recordId, status: 'rejected', reason };
  }
}

syncRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = req.body as Partial<SyncPushRequest> | undefined;
    if (!body || !Array.isArray(body.entries)) {
      res.status(400).json({ error: 'entries array is required' });
      return;
    }

    const results: SyncApplyResult[] = [];

    // Refuse the whole batch, so the client keeps every entry queued for its real author.
    if (body.entries.some((e) => e.authorStaffId && e.authorStaffId !== req.user!.staffId)) {
      res.status(409).json({ error: 'Queued changes belong to a different staff member' });
      return;
    }

    // Sequential, not parallel: preserves causal order within a batch (e.g.
    // a visit created earlier in the same push that a later prescription
    // references) and keeps stock-decrement/version updates race-free.
    for (const entry of body.entries) {
      const result = await applyEntry(entry, req.user!.id, req.user!.role);
      results.push(result);
      // Later entries may depend on this one, so leave them all queued.
      if (result.status === 'retry') break;
    }

    const response: SyncPushResponse = { results };
    res.json(response);
  } catch (err) {
    next(err);
  }
});
