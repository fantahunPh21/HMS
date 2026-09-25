import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Price Lists & Items (Versioned, per payer tier)
  if (!(await knex.schema.hasTable('price_list_items'))) {
    await knex.schema.createTable('price_list_items', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('service_code', 64).notNullable();
      table.string('service_name', 255).notNullable();
      table.string('category', 64).notNullable(); // consultation, laboratory, pharmacy, bed_stay, procedure, consumable
      table.string('payer_tier', 64).notNullable().defaultTo('cash'); // cash, cbhi, corporate, standard
      table.decimal('unit_price', 12, 2).notNullable();
      table.boolean('is_taxable').notNullable().defaultTo(false);
      table.decimal('tax_rate_percent', 5, 2).notNullable().defaultTo(0);
      table.boolean('is_active').notNullable().defaultTo(true);
      table.timestamps(true, true);

      table.unique(['service_code', 'payer_tier']);
    });
  }

  // 2. Charges Ledger (Capture at moment of service with snapshot price & source lock)
  if (!(await knex.schema.hasTable('charges'))) {
    await knex.schema.createTable('charges', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('encounter_type', 32).notNullable().defaultTo('opd'); // opd, ipd, emergency
      table.string('encounter_id', 128).nullable();
      table.string('service_code', 64).notNullable();
      table.string('service_description', 255).notNullable();
      table.integer('quantity').notNullable().defaultTo(1);
      table.decimal('unit_price', 12, 2).notNullable();
      table.decimal('total_price', 12, 2).notNullable();
      table.string('payer_category', 64).notNullable().defaultTo('cash');
      table.string('source_type', 64).notNullable(); // opd_consultation, prescription_dispense, lab_order, bed_day, consumable_issue, procedure_service
      table.string('source_id', 128).notNullable();
      table.string('status', 32).notNullable().defaultTo('pending'); // pending, billed, paid, reversed
      table.uuid('invoice_id').nullable();
      table.text('reversed_reason').nullable();
      table.timestamps(true, true);

      table.index(['patient_id', 'status']);
      table.index(['source_type', 'source_id']);
    });

    // Unique partial index on active charges to prevent double-billing of the same service/dispense
    await knex.raw(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_charges_source_unique_active
      ON charges (source_type, source_id)
      WHERE status != 'reversed';
    `);
  }

  // 3. Cashier Shifts (Opening float, cash-up, over/short tracking)
  if (!(await knex.schema.hasTable('cashier_shifts'))) {
    await knex.schema.createTable('cashier_shifts', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('shift_number', 64).notNullable().unique();
      table.string('cashier_id', 64).notNullable();
      table.string('cashier_name', 128).notNullable();
      table.timestamp('opened_at').notNullable().defaultTo(knex.fn.now());
      table.timestamp('closed_at').nullable();
      table.decimal('opening_float', 12, 2).notNullable().defaultTo(0);
      table.decimal('total_collected_cash', 12, 2).notNullable().defaultTo(0);
      table.decimal('total_collected_digital', 12, 2).notNullable().defaultTo(0);
      table.decimal('expected_cash_drawer', 12, 2).notNullable().defaultTo(0);
      table.decimal('actual_cash_counted', 12, 2).nullable();
      table.decimal('over_short_amount', 12, 2).nullable();
      table.string('status', 32).notNullable().defaultTo('open'); // open, closed
      table.string('supervisor_id', 64).nullable();
      table.string('supervisor_name', 128).nullable();
      table.text('supervisor_notes').nullable();
      table.timestamps(true, true);

      table.index(['cashier_id', 'status']);
    });
  }

  // 4. Update Invoices table with balance, tax, discount, shift fields
  const hasInvoicesTable = await knex.schema.hasTable('invoices');
  if (hasInvoicesTable) {
    await knex.schema.alterTable('invoices', (table) => {
      table.string('encounter_type', 32).nullable();
      table.string('encounter_id', 128).nullable();
      table.decimal('subtotal', 12, 2).nullable();
      table.decimal('discount_amount', 12, 2).nullable().defaultTo(0);
      table.decimal('tax_amount', 12, 2).nullable().defaultTo(0);
      table.decimal('paid_amount', 12, 2).nullable().defaultTo(0);
      table.decimal('balance_due', 12, 2).nullable().defaultTo(0);
      table.uuid('shift_id').nullable();
    });
  }

  // 5. Payments Table (Split tender, receipts, idempotency)
  if (!(await knex.schema.hasTable('payments'))) {
    await knex.schema.createTable('payments', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('receipt_number', 64).notNullable().unique();
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.uuid('shift_id').nullable().references('id').inTable('cashier_shifts').onDelete('SET NULL');
      table.string('cashier_id', 64).notNullable();
      table.string('cashier_name', 128).notNullable();
      table.decimal('total_amount', 12, 2).notNullable();
      table.decimal('tendered_amount', 12, 2).notNullable().defaultTo(0);
      table.decimal('change_amount', 12, 2).notNullable().defaultTo(0);
      table.string('method', 64).notNullable().defaultTo('cash'); // cash, telebirr, cbe_birr, card_pos, bank_transfer, insurance_receivable, waiver_grant
      table.string('reference_number', 128).nullable();
      table.string('status', 32).notNullable().defaultTo('completed'); // completed, voided, refunded
      table.jsonb('allocations').notNullable().defaultTo('[]');
      table.string('idempotency_key', 128).nullable().unique();
      table.text('notes').nullable();
      table.timestamps(true, true);

      table.index(['patient_id', 'created_at']);
      table.index(['shift_id', 'created_at']);
    });
  }

  // 6. Refunds & Voids (Audited with reason & supervisor approval)
  if (!(await knex.schema.hasTable('refunds'))) {
    await knex.schema.createTable('refunds', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('payment_id').notNullable().references('id').inTable('payments').onDelete('CASCADE');
      table.uuid('invoice_id').notNullable().references('id').inTable('invoices').onDelete('CASCADE');
      table.decimal('amount', 12, 2).notNullable();
      table.text('reason').notNullable();
      table.string('requested_by', 64).notNullable();
      table.string('approved_by', 64).nullable();
      table.string('status', 32).notNullable().defaultTo('pending'); // pending, approved, rejected
      table.timestamps(true, true);
    });
  }

  // 7. Credit Notes
  if (!(await knex.schema.hasTable('credit_notes'))) {
    await knex.schema.createTable('credit_notes', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('credit_note_id', 64).notNullable().unique();
      table.uuid('invoice_id').notNullable().references('id').inTable('invoices').onDelete('CASCADE');
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.decimal('amount', 12, 2).notNullable();
      table.text('reason').notNullable();
      table.string('issued_by', 64).notNullable();
      table.timestamps(true, true);
    });
  }

  // 8. Financial Clearances (Separates financial discharge from clinical discharge with senior override)
  if (!(await knex.schema.hasTable('financial_clearances'))) {
    await knex.schema.createTable('financial_clearances', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.uuid('admission_id').nullable();
      table.boolean('can_discharge').notNullable().defaultTo(false);
      table.decimal('total_balance_due', 12, 2).notNullable().defaultTo(0);
      table.boolean('is_overridden').notNullable().defaultTo(false);
      table.text('override_reason').nullable();
      table.string('override_by', 64).nullable();
      table.timestamp('override_at').nullable();
      table.timestamps(true, true);

      table.index(['patient_id', 'admission_id']);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('financial_clearances');
  await knex.schema.dropTableIfExists('credit_notes');
  await knex.schema.dropTableIfExists('refunds');
  await knex.schema.dropTableIfExists('payments');
  await knex.schema.dropTableIfExists('cashier_shifts');
  await knex.schema.dropTableIfExists('charges');
  await knex.schema.dropTableIfExists('price_list_items');
}
