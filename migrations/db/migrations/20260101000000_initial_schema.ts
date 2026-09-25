import type { Knex } from 'knex';

/**
 * Core schema from the guide's Section 5 (Database Schema Overview).
 *
 * `version` + `updated_at` + `is_deleted` are added to the tables the client
 * writes offline-first and syncs back (per shared/src/syncTypes.ts's
 * SyncTableName list, mirroring guide Section 7): patients, opd_visits,
 * admissions, beds, lab_orders, prescriptions, inventory_items, referrals,
 * invoices. Master data / log tables (staff, departments, hmis_exports,
 * audit_log) get created_at/updated_at only.
 *
 * Human-readable document IDs (mrn, visit_id, etc.) follow the
 * `HMS-<PREFIX>-<YYYY>-#####` format from shared/src/idFormats.ts.
 */

function syncableColumns(table: Knex.CreateTableBuilder): void {
  table.integer('version').notNullable().defaultTo(1);
  table.boolean('is_deleted').notNullable().defaultTo(false);
  table.timestamps(true, true);
}

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto');

  await knex.schema.createTable('departments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('name').notNullable();
    table.text('type').notNullable(); // OPD | Ward | Lab | Pharmacy | Billing
    table.timestamps(true, true);
  });

  await knex.schema.createTable('staff', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('staff_id').notNullable().unique();
    table.text('name').notNullable();
    table.text('role').notNullable(); // see shared/src/roles.ts
    table.uuid('department_id').references('id').inTable('departments');
    table.boolean('active').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex.schema.createTable('patients', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('mrn').notNullable().unique();
    table.text('full_name').notNullable();
    table.date('date_of_birth');
    table.text('sex');
    table.text('kebele');
    table.text('woreda');
    table.text('phone');
    table.text('payer_category'); // see shared/src/payerCategories.ts
    syncableColumns(table);
  });

  await knex.schema.createTable('opd_visits', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('visit_id').notNullable().unique();
    table.uuid('patient_id').notNullable().references('id').inTable('patients');
    table.uuid('department_id').references('id').inTable('departments');
    table.jsonb('vitals');
    table.text('notes');
    table.text('diagnosis_code');
    table.uuid('created_by').references('id').inTable('staff');
    syncableColumns(table);
  });

  await knex.schema.createTable('beds', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('bed_id').notNullable().unique();
    // "ward" is a department of type Ward, per the guide's schema note.
    table.uuid('ward_id').references('id').inTable('departments');
    table.text('status').notNullable().defaultTo('available'); // available | occupied
    syncableColumns(table);
  });

  await knex.schema.createTable('admissions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('admission_id').notNullable().unique();
    table.uuid('patient_id').notNullable().references('id').inTable('patients');
    table.uuid('ward_id').references('id').inTable('departments');
    table.uuid('bed_id').references('id').inTable('beds');
    table.timestamp('admit_date').notNullable();
    table.timestamp('discharge_date');
    table.text('discharge_summary');
    syncableColumns(table);
  });

  await knex.schema.createTable('lab_orders', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('order_id').notNullable().unique();
    table.uuid('visit_id').references('id').inTable('opd_visits');
    table.uuid('admission_id').references('id').inTable('admissions');
    table.text('test_type').notNullable();
    table.text('status').notNullable().defaultTo('pending');
    table.text('result');
    table.boolean('flagged').notNullable().defaultTo(false);
    syncableColumns(table);
  });

  await knex.schema.createTable('prescriptions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('rx_id').notNullable().unique();
    table.uuid('visit_id').references('id').inTable('opd_visits');
    table.uuid('admission_id').references('id').inTable('admissions');
    table.jsonb('items').notNullable().defaultTo('[]'); // [{ drug, qty, dose }]
    table.uuid('dispensed_by').references('id').inTable('staff');
    syncableColumns(table);
  });

  await knex.schema.createTable('inventory_items', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('item_code').notNullable().unique();
    table.text('name').notNullable();
    table.text('unit').notNullable();
    table.integer('stock_qty').notNullable().defaultTo(0);
    table.integer('reorder_level').notNullable().defaultTo(0);
    table.date('expiry_date');
    syncableColumns(table);
  });

  await knex.schema.createTable('referrals', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('referral_id').notNullable().unique();
    table.uuid('patient_id').notNullable().references('id').inTable('patients');
    table.text('direction').notNullable(); // in | out
    table.text('facility').notNullable();
    table.text('reason');
    table.text('status').notNullable().defaultTo('open');
    syncableColumns(table);
  });

  await knex.schema.createTable('invoices', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('invoice_id').notNullable().unique();
    table.uuid('patient_id').notNullable().references('id').inTable('patients');
    table.jsonb('line_items').notNullable().defaultTo('[]');
    table.text('payer_category'); // see shared/src/payerCategories.ts
    table.decimal('amount', 12, 2).notNullable().defaultTo(0);
    table.text('status').notNullable().defaultTo('unpaid');
    syncableColumns(table);
  });

  await knex.schema.createTable('hmis_exports', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('export_id').notNullable().unique();
    table.text('period').notNullable();
    table.text('indicator_set').notNullable();
    table.text('file_path');
    table.uuid('submitted_by').references('id').inTable('staff');
    table.timestamp('submitted_at');
    table.timestamps(true, true);
  });

  await knex.schema.createTable('audit_log', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('user_id').references('id').inTable('staff');
    table.text('table_name').notNullable();
    table.text('record_id').notNullable();
    table.text('action').notNullable(); // create | update | delete
    table.timestamp('timestamp').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('audit_log');
  await knex.schema.dropTableIfExists('hmis_exports');
  await knex.schema.dropTableIfExists('invoices');
  await knex.schema.dropTableIfExists('referrals');
  await knex.schema.dropTableIfExists('inventory_items');
  await knex.schema.dropTableIfExists('prescriptions');
  await knex.schema.dropTableIfExists('lab_orders');
  await knex.schema.dropTableIfExists('admissions');
  await knex.schema.dropTableIfExists('beds');
  await knex.schema.dropTableIfExists('opd_visits');
  await knex.schema.dropTableIfExists('patients');
  await knex.schema.dropTableIfExists('staff');
  await knex.schema.dropTableIfExists('departments');
}
