import type { Knex } from 'knex';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';
import {
  labInstrumentsService,
  QcFailureBlockingError,
} from '../labInstruments/service.js';

export interface CreateLabOrderInput {
  visit_id?: string;
  admission_id?: string;
  test_type: string;
  priority?: 'routine' | 'urgent' | 'stat';
  reason?: string;
  instrument_id?: string;
  method_name?: string;
}

export interface EnterResultInput {
  result: string;
  flagged?: boolean;
  instrument_id?: string;
  method_name?: string;
  dilution_factor?: number;
  is_rerun?: boolean;
  analyzer_flags?: string;
  calculated_formula?: string;
}

export class AlreadyCollectedError extends Error {
  constructor() {
    super('This lab order has already had its sample collected');
    this.name = 'AlreadyCollectedError';
  }
}

export class AlreadyResultedError extends Error {
  constructor() {
    super('This lab order already has a result');
    this.name = 'AlreadyResultedError';
  }
}

export class SampleNotCollectedError extends Error {
  constructor() {
    super('The sample must be collected before a result can be entered');
    this.name = 'SampleNotCollectedError';
  }
}

export class InvalidWorkflowTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWorkflowTransitionError';
  }
}

const ORDER_COLUMNS = [
  'lab_orders.id',
  'lab_orders.order_id',
  'lab_orders.visit_id',
  'lab_orders.admission_id',
  'patients.mrn',
  'patients.full_name',
  'patients.sex as gender',
  'patients.date_of_birth',
  'lab_orders.test_type',
  'lab_orders.priority',
  'lab_orders.reason',
  'lab_orders.status',
  'lab_orders.result',
  'lab_orders.flagged',
  'lab_orders.rejection_reason',
  'lab_orders.instrument_id',
  'lab_orders.method_name',
  'lab_orders.dilution_factor',
  'lab_orders.is_auto_verified',
  'lab_orders.is_rerun',
  'lab_orders.analyzer_flags',
  'lab_orders.delta_flag',
  'lab_orders.calculated_formula',
  'lab_instruments.name as instrument_name',
  'lab_instruments.instrument_code',
  'lab_orders.entered_by',
  'lab_orders.verified_by',
  'lab_orders.reviewed_by',
  'lab_orders.claimed_by',
  'lab_orders.claimed_at',
  'lab_orders.version',
  'lab_orders.created_at',
  'lab_orders.updated_at',
];

function orderQuery(executor: Knex | Knex.Transaction = db) {
  return executor('lab_orders')
    .leftJoin('opd_visits', 'lab_orders.visit_id', 'opd_visits.id')
    .leftJoin('patients', 'opd_visits.patient_id', 'patients.id')
    .leftJoin('lab_instruments', 'lab_orders.instrument_id', 'lab_instruments.id');
}

/** Accepts an executor so callers inside a transaction see their own uncommitted writes. */
async function getByIdWith(executor: Knex | Knex.Transaction, id: string) {
  return orderQuery(executor).select(ORDER_COLUMNS).where('lab_orders.id', id).first();
}

/**
 * Lab order lifecycle, Equipment Mapping, QC Enforcement, & Maker-Checker Workflow
 */
export const labOrdersService = {
  async create(input: CreateLabOrderInput, actorId: string) {
    return db.transaction(async (trx) => {
      const orderId = await generateNextDocumentId('LAB');

      // Auto-resolve mapped instrument if not specified
      let resolvedInstrumentId = input.instrument_id || null;
      let resolvedMethodName = input.method_name || null;

      if (!resolvedInstrumentId) {
        const resolved = await labInstrumentsService.getResolvedInstrumentForTest(input.test_type);
        if (resolved) {
          resolvedInstrumentId = resolved.instrument_id;
          resolvedMethodName = resolved.method_name;
        }
      }

      const [order] = await trx('lab_orders')
        .insert({
          ...input,
          order_id: orderId,
          priority: input.priority || 'routine',
          reason: input.reason || null,
          instrument_id: resolvedInstrumentId,
          method_name: resolvedMethodName,
          status: 'ordered',
        })
        .returning('id');

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: order.id, action: 'create' },
        trx,
      );

      return getByIdWith(trx, order.id);
    });
  },

  async listQueue(status?: string) {
    const q = orderQuery().select(ORDER_COLUMNS).where('lab_orders.is_deleted', false);
    if (status) q.andWhere('lab_orders.status', status);
    return q.orderBy('lab_orders.created_at', 'asc');
  },

  async getById(id: string) {
    return getByIdWith(db, id);
  },

  async claim(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;

      await trx('lab_orders')
        .where({ id })
        .update({
          claimed_by: actorId,
          claimed_at: trx.fn.now(),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async unclaim(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;

      await trx('lab_orders')
        .where({ id })
        .update({
          claimed_by: null,
          claimed_at: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async collect(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;
      if (order.status !== 'ordered') {
        throw new AlreadyCollectedError();
      }

      await trx('lab_orders')
        .where({ id })
        .update({
          status: 'sample_collected',
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      // Automatically create specimen tracking & chain-of-custody entry
      await labInstrumentsService.ensureSpecimen(id, 'whole_blood', actorId);

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async rejectSample(id: string, rejectionReason: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;

      await trx('lab_orders')
        .where({ id })
        .update({
          status: 'rejected',
          rejection_reason: rejectionReason,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async enterResult(id: string, input: EnterResultInput, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;
      if (order.status === 'resulted' || order.status === 'verified') {
        throw new AlreadyResultedError();
      }
      if (order.status !== 'sample_collected') {
        throw new SampleNotCollectedError();
      }

      const instrumentId = input.instrument_id || order.instrument_id;
      const methodName = input.method_name || order.method_name;

      // 1. Check QC Hard Stop if instrument is linked
      if (instrumentId) {
        await labInstrumentsService.checkQcReleaseBlock(instrumentId, order.test_type);
      }

      // 2. Delta Check evaluation
      let deltaFlag: string | null = null;
      const numericVal = parseFloat(input.result);
      if (!isNaN(numericVal)) {
        const orderDetails = await getByIdWith(trx, id);
        if (orderDetails?.mrn) {
          const delta = await labInstrumentsService.evaluateDeltaCheck(orderDetails.mrn, order.test_type, numericVal);
          if (delta && delta.isDeltaExceeded) {
            deltaFlag = `Delta check variance: ${delta.percentChange > 0 ? '+' : ''}${delta.percentChange}% vs historical`;
          }
        }
      }

      // 3. Auto-Verification logic:
      // If within reference range, no flags, no delta alert, not marked critical
      const canAutoVerify = !input.flagged && !input.analyzer_flags && !deltaFlag;

      await trx('lab_orders')
        .where({ id })
        .update({
          result: input.result,
          flagged: input.flagged ?? false,
          instrument_id: instrumentId,
          method_name: methodName,
          dilution_factor: input.dilution_factor || 1.0,
          is_rerun: input.is_rerun || false,
          analyzer_flags: input.analyzer_flags || null,
          delta_flag: deltaFlag,
          calculated_formula: input.calculated_formula || null,
          entered_by: actorId,
          status: canAutoVerify ? 'verified' : 'resulted',
          is_auto_verified: canAutoVerify,
          verified_by: canAutoVerify ? actorId : null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async verifyResult(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;
      if (order.status !== 'resulted' && order.status !== 'result_entered') {
        throw new InvalidWorkflowTransitionError('Only resulted tests can be verified');
      }

      await trx('lab_orders')
        .where({ id })
        .update({
          verified_by: actorId,
          status: 'verified',
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async reviewResult(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const order = await trx('lab_orders').where({ id }).first();
      if (!order) return undefined;
      if (order.status !== 'verified' && order.status !== 'resulted') {
        throw new InvalidWorkflowTransitionError('Only resulted or verified tests can be reviewed');
      }

      await trx('lab_orders')
        .where({ id })
        .update({
          reviewed_by: actorId,
          status: 'reviewed',
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_orders', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },
};
