import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';
import { computeStockDecrements, type Shortage } from './stockDecrement.js';

export interface PrescriptionItemInput {
  item_code: string;
  qty: number;
  dose: string;
}

export interface CreatePrescriptionInput {
  /** Optional client-supplied id (offline-sync path) — omitted on the normal REST path. */
  id?: string;
  visit_id?: string;
  admission_id?: string;
  items: PrescriptionItemInput[];
}

export class UnknownItemCodeError extends Error {
  constructor(public itemCodes: string[]) {
    super(`Unknown item_code(s): ${itemCodes.join(', ')}`);
    this.name = 'UnknownItemCodeError';
  }
}

export class InsufficientStockError extends Error {
  constructor(public shortages: Shortage[]) {
    super('Insufficient stock to dispense this prescription');
    this.name = 'InsufficientStockError';
  }
}

export class AlreadyDispensedError extends Error {
  constructor() {
    super('This prescription has already been dispensed');
    this.name = 'AlreadyDispensedError';
  }
}

/**
 * Prescription intake / dispense with automatic stock decrement — guide
 * Phase 1 step 5. `items` is validated against real inventory_items rows at
 * intake time so dispense can later decrement the right stock by item_code.
 */
export const prescriptionsService = {
  async create(input: CreatePrescriptionInput, actorId: string) {
    return db.transaction(async (trx) => {
      const itemCodes = [...new Set(input.items.map((i) => i.item_code))];
      const found = await trx('inventory_items')
        .whereIn('item_code', itemCodes)
        .pluck('item_code');

      const unknown = itemCodes.filter((code) => !found.includes(code));
      if (unknown.length > 0) {
        throw new UnknownItemCodeError(unknown);
      }

      const rxId = await generateNextDocumentId('RX');

      const [prescription] = await trx('prescriptions')
        .insert({
          ...(input.id ? { id: input.id } : {}),
          rx_id: rxId,
          visit_id: input.visit_id,
          admission_id: input.admission_id,
          items: JSON.stringify(input.items),
          status: 'pending',
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'prescriptions', recordId: prescription.id, action: 'create' },
        trx,
      );

      return prescription;
    });
  },

  async list(status?: string) {
    const q = db('prescriptions').where('is_deleted', false);
    if (status) q.andWhere('status', status);
    return q.orderBy('created_at', 'asc');
  },

  async getById(id: string) {
    return db('prescriptions').where({ id, is_deleted: false }).first();
  },

  async dispense(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      // Row lock: a concurrent dispense waits here, then sees status 'dispensed'.
      const prescription = await trx('prescriptions').where({ id }).forUpdate().first();
      if (!prescription) return undefined;
      if (prescription.status === 'dispensed') {
        throw new AlreadyDispensedError();
      }

      const items = prescription.items as PrescriptionItemInput[];
      const itemCodes = [...new Set(items.map((i) => i.item_code))];

      const stockRows = await trx('inventory_items')
        .whereIn('item_code', itemCodes)
        .forUpdate()
        .select('item_code', 'stock_qty');
      const stockByCode = new Map(stockRows.map((r) => [r.item_code as string, r.stock_qty as number]));

      const result = computeStockDecrements(items, stockByCode);
      if (!result.ok) {
        throw new InsufficientStockError(result.shortages);
      }

      for (const [itemCode, newQty] of result.decrements) {
        await trx('inventory_items')
          .where({ item_code: itemCode })
          .update({ stock_qty: newQty, updated_at: trx.fn.now(), version: trx.raw('version + 1') });
      }

      const [updated] = await trx('prescriptions')
        .where({ id })
        .update({
          status: 'dispensed',
          dispensed_by: actorId,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'prescriptions', recordId: id, action: 'update' },
        trx,
      );

      return updated;
    });
  },
};
