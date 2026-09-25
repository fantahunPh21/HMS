import { getExpiryBand } from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CreateIndentInput {
  source_store_id: string; // destination store requesting stock
  destination_store_id?: string; // main store fulfilling
  priority?: 'routine' | 'urgent' | 'stat';
  items: Array<{
    item_code: string;
    requested_qty: number;
    unit: string;
  }>;
  notes?: string;
}

export interface CreateSivInput {
  indent_id?: string;
  from_store_id: string;
  to_store_id: string;
  lines: Array<{
    item_code: string;
    batch_number: string;
    expiry_date: string;
    quantity_issued: number;
    unit: string;
  }>;
  remarks?: string;
}

export const pharmacyService = {
  async listStores() {
    return db('pharmacy_stores').where({ is_active: true }).orderBy('name', 'asc');
  },

  async listBatches(itemCode?: string) {
    const q = db('item_batches')
      .join('inventory_items', 'item_batches.item_code', 'inventory_items.item_code')
      .leftJoin('pharmacy_stores', 'item_batches.store_id', 'pharmacy_stores.id')
      .select(
        'item_batches.*',
        'inventory_items.name as item_name',
        'inventory_items.unit as item_unit',
        'pharmacy_stores.name as store_name',
      )
      .where('item_batches.is_deleted', false);

    if (itemCode) {
      q.andWhere('item_batches.item_code', itemCode);
    }

    const rows = await q.orderBy('item_batches.expiry_date', 'asc'); // FEFO order

    return rows.map((batch) => {
      const { band, daysRemaining } = getExpiryBand(batch.expiry_date);
      return {
        ...batch,
        cost_price: Number(batch.cost_price),
        selling_price: Number(batch.selling_price),
        stock_qty: Number(batch.stock_qty),
        expiry_band: band,
        days_remaining: daysRemaining,
      };
    });
  },

  async getExpiryDashboard() {
    const batches = await this.listBatches();

    const summary = {
      total_batches: batches.length,
      normal: 0,
      amber_180d: 0,
      orange_90d: 0,
      red_30d: 0,
      expired: 0,
      total_value_at_risk: 0,
    };

    for (const b of batches) {
      const val = b.stock_qty * b.cost_price;
      if (b.expiry_band === 'expired') {
        summary.expired += 1;
        summary.total_value_at_risk += val;
      } else if (b.expiry_band === 'red') {
        summary.red_30d += 1;
        summary.total_value_at_risk += val;
      } else if (b.expiry_band === 'orange') {
        summary.orange_90d += 1;
        summary.total_value_at_risk += val;
      } else if (b.expiry_band === 'amber') {
        summary.amber_180d += 1;
      } else {
        summary.normal += 1;
      }
    }

    summary.total_value_at_risk = parseFloat(summary.total_value_at_risk.toFixed(2));
    return { summary, batches };
  },

  async listIndents(status?: string) {
    const q = db('indents')
      .leftJoin('pharmacy_stores as source', 'indents.source_store_id', 'source.id')
      .leftJoin('pharmacy_stores as dest', 'indents.destination_store_id', 'dest.id')
      .leftJoin('staff', 'indents.requested_by', 'staff.id')
      .select(
        'indents.*',
        'source.name as source_store_name',
        'dest.name as destination_store_name',
        'staff.name as requested_by_name',
      )
      .where('indents.is_deleted', false);

    if (status) q.andWhere('indents.status', status);
    return q.orderBy('indents.created_at', 'desc');
  },

  async createIndent(input: CreateIndentInput, actorId: string) {
    return db.transaction(async (trx) => {
      const indentNumber = await generateNextDocumentId('IND');

      // Default main store if not specified
      let destStoreId = input.destination_store_id;
      if (!destStoreId) {
        const mainStore = await trx('pharmacy_stores').where({ store_type: 'main_store' }).first();
        destStoreId = mainStore?.id;
      }

      const [indent] = await trx('indents')
        .insert({
          indent_number: indentNumber,
          source_store_id: input.source_store_id,
          destination_store_id: destStoreId,
          priority: input.priority || 'routine',
          items: JSON.stringify(input.items),
          notes: input.notes || null,
          status: 'submitted',
          requested_by: actorId,
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'indents', recordId: indent.id, action: 'create' },
        trx,
      );

      return indent;
    });
  },

  async listSivs(status?: string) {
    const q = db('stock_issue_vouchers')
      .leftJoin('pharmacy_stores as from_store', 'stock_issue_vouchers.from_store_id', 'from_store.id')
      .leftJoin('pharmacy_stores as to_store', 'stock_issue_vouchers.to_store_id', 'to_store.id')
      .leftJoin('staff as issuer', 'stock_issue_vouchers.issued_by', 'issuer.id')
      .leftJoin('staff as receiver', 'stock_issue_vouchers.received_by', 'receiver.id')
      .select(
        'stock_issue_vouchers.*',
        'from_store.name as from_store_name',
        'to_store.name as to_store_name',
        'issuer.name as issued_by_name',
        'receiver.name as received_by_name',
      )
      .where('stock_issue_vouchers.is_deleted', false);

    if (status) q.andWhere('stock_issue_vouchers.status', status);
    return q.orderBy('stock_issue_vouchers.created_at', 'desc');
  },

  async createSiv(input: CreateSivInput, actorId: string) {
    return db.transaction(async (trx) => {
      const sivNumber = await generateNextDocumentId('SIV');

      // Deduct from batch stock or mark in transit
      for (const line of input.lines) {
        await trx('item_batches')
          .where({
            item_code: line.item_code,
            batch_number: line.batch_number,
          })
          .decrement('stock_qty', line.quantity_issued);
      }

      const [siv] = await trx('stock_issue_vouchers')
        .insert({
          siv_number: sivNumber,
          indent_id: input.indent_id || null,
          from_store_id: input.from_store_id,
          to_store_id: input.to_store_id,
          lines: JSON.stringify(lineItemsWithDefaults(input.lines)),
          remarks: input.remarks || null,
          status: 'in_transit',
          issued_by: actorId,
          issued_at: trx.fn.now(),
        })
        .returning('*');

      if (input.indent_id) {
        await trx('indents')
          .where({ id: input.indent_id })
          .update({ status: 'fulfilled', updated_at: trx.fn.now() });
      }

      await recordAuditLog(
        { userId: actorId, tableName: 'stock_issue_vouchers', recordId: siv.id, action: 'create' },
        trx,
      );

      return siv;
    });
  },

  async receiveSiv(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const siv = await trx('stock_issue_vouchers').where({ id }).first();
      if (!siv) return undefined;
      if (siv.status === 'received') {
        throw new Error('This SIV has already been received');
      }

      const lines = siv.lines as Array<{
        item_code: string;
        batch_number: string;
        expiry_date: string;
        quantity_issued: number;
        quantity_received?: number;
      }>;

      // Increment destination store batch
      for (const line of lines) {
        const qty = line.quantity_received ?? line.quantity_issued;

        const existingBatch = await trx('item_batches')
          .where({
            item_code: line.item_code,
            batch_number: line.batch_number,
            store_id: siv.to_store_id,
          })
          .first();

        if (existingBatch) {
          await trx('item_batches')
            .where({ id: existingBatch.id })
            .increment('stock_qty', qty);
        } else {
          await trx('item_batches').insert({
            item_code: line.item_code,
            batch_number: line.batch_number,
            expiry_date: line.expiry_date,
            stock_qty: qty,
            store_id: siv.to_store_id,
            status: 'available',
          });
        }
      }

      const [updated] = await trx('stock_issue_vouchers')
        .where({ id })
        .update({
          status: 'received',
          received_by: actorId,
          received_at: trx.fn.now(),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'stock_issue_vouchers', recordId: id, action: 'update' },
        trx,
      );

      return updated;
    });
  },
};

function lineItemsWithDefaults(lines: CreateSivInput['lines']) {
  return lines.map((l) => ({
    ...l,
    quantity_received: l.quantity_issued,
  }));
}
