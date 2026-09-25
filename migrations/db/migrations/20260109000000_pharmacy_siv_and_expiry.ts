import type { Knex } from 'knex';

/**
 * Migration for Pharmacy Module: Stores, Item Batches, SIV, Indents, and Expiry Tracking
 * per docs/PHARMACY_MODULE_DESIGN.md
 */
export async function up(knex: Knex): Promise<void> {
  // 1. Pharmacy Store Locations (Main Store, OPD Counter, IPD Pharmacy, Ward Sub-store, Crash Cart, Quarantine)
  await knex.schema.createTable('pharmacy_stores', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('code').notNullable().unique();
    table.text('name').notNullable();
    table.text('store_type').notNullable().defaultTo('main_store'); // main_store | opd_counter | ipd_pharmacy | ward_substore | crash_cart | quarantine
    table.uuid('department_id').references('id').inTable('departments');
    table.boolean('is_cold_chain').notNullable().defaultTo(false);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 2. Item Batches for FEFO, cost, selling price, and expiry tracking
  await knex.schema.createTable('item_batches', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('item_code').notNullable().references('item_code').inTable('inventory_items');
    table.text('batch_number').notNullable();
    table.date('mfg_date');
    table.date('expiry_date').notNullable();
    table.decimal('cost_price', 12, 2).notNullable().defaultTo(0);
    table.decimal('selling_price', 12, 2).notNullable().defaultTo(0);
    table.text('status').notNullable().defaultTo('available'); // quarantine | available | reserved | blocked | expired | recalled | disposed
    table.integer('stock_qty').notNullable().defaultTo(0);
    table.uuid('store_id').references('id').inTable('pharmacy_stores');
    table.text('barcode');
    table.integer('version').notNullable().defaultTo(1);
    table.boolean('is_deleted').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 3. Indents (Internal Requisitions from wards/counters to main store)
  await knex.schema.createTable('indents', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('indent_number').notNullable().unique();
    table.uuid('source_store_id').references('id').inTable('pharmacy_stores'); // destination receiving stock
    table.uuid('destination_store_id').references('id').inTable('pharmacy_stores'); // main store fulfilling
    table.text('status').notNullable().defaultTo('submitted'); // draft | submitted | approved | partially_issued | fulfilled | rejected
    table.text('priority').notNullable().defaultTo('routine'); // routine | urgent | stat
    table.jsonb('items').notNullable().defaultTo('[]'); // [{ item_code, requested_qty, approved_qty, unit }]
    table.text('notes');
    table.uuid('requested_by').references('id').inTable('staff');
    table.uuid('approved_by').references('id').inTable('staff');
    table.integer('version').notNullable().defaultTo(1);
    table.boolean('is_deleted').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 4. Stock Issue Vouchers (SIV)
  await knex.schema.createTable('stock_issue_vouchers', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('siv_number').notNullable().unique();
    table.uuid('indent_id').references('id').inTable('indents');
    table.uuid('from_store_id').references('id').inTable('pharmacy_stores');
    table.uuid('to_store_id').references('id').inTable('pharmacy_stores');
    table.text('status').notNullable().defaultTo('created'); // created | in_transit | partially_received | received | cancelled
    table.jsonb('lines').notNullable().defaultTo('[]'); // [{ item_code, batch_number, expiry_date, quantity_issued, quantity_received, unit }]
    table.text('remarks');
    table.uuid('issued_by').references('id').inTable('staff');
    table.uuid('received_by').references('id').inTable('staff');
    table.timestamp('issued_at', { useTz: true });
    table.timestamp('received_at', { useTz: true });
    table.integer('version').notNullable().defaultTo(1);
    table.boolean('is_deleted').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 5. Batch Recalls and Disposals
  await knex.schema.createTable('batch_recalls', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('batch_number').notNullable();
    table.text('item_code').notNullable().references('item_code').inTable('inventory_items');
    table.text('reason').notNullable();
    table.text('status').notNullable().defaultTo('active'); // active | completed | cancelled
    table.uuid('initiated_by').references('id').inTable('staff');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('batch_recalls');
  await knex.schema.dropTableIfExists('stock_issue_vouchers');
  await knex.schema.dropTableIfExists('indents');
  await knex.schema.dropTableIfExists('item_batches');
  await knex.schema.dropTableIfExists('pharmacy_stores');
}
