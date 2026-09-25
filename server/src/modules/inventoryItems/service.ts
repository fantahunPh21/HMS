import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

const EXPIRY_ALERT_WINDOW_DAYS = 30;

export class NegativeStockError extends Error {
  constructor() {
    super('Adjustment would result in negative stock');
    this.name = 'NegativeStockError';
  }
}

/**
 * Stock lookup and low-stock/expiry alerting — guide Phase 1 step 6. Alerts
 * are a plain query over the existing table, not a scheduled job, per the
 * guide's minimal framing at this phase.
 */
export const inventoryItemsService = {
  async list(q?: string) {
    const query = db('inventory_items').where('is_deleted', false);
    if (q) {
      query.andWhere((builder) => {
        builder.where('name', 'ilike', `%${q}%`).orWhere('item_code', 'ilike', `%${q}%`);
      });
    }
    return query.orderBy('name').limit(100);
  },

  async listAlerts() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + EXPIRY_ALERT_WINDOW_DAYS);

    return db('inventory_items')
      .where('is_deleted', false)
      .andWhere((builder) => {
        builder
          .whereRaw('stock_qty <= reorder_level')
          .orWhere('expiry_date', '<=', cutoff.toISOString().slice(0, 10));
      })
      .orderBy('name');
  },

  async adjust(id: string, delta: number, actorId: string) {
    return db.transaction(async (trx) => {
      const current = await trx('inventory_items').where({ id }).first();
      if (!current) return undefined;

      const newQty = current.stock_qty + delta;
      if (newQty < 0) {
        throw new NegativeStockError();
      }

      const [updated] = await trx('inventory_items')
        .where({ id })
        .update({ stock_qty: newQty, version: trx.raw('version + 1'), updated_at: trx.fn.now() })
        .returning('*');

      await recordAuditLog(
        {
          userId: actorId,
          tableName: 'inventory_items',
          recordId: id,
          action: 'update',
        },
        trx,
      );

      return updated;
    });
  },
};
