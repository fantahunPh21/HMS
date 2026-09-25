import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasCashierShifts = await knex.schema.hasTable('cashier_shifts');
  if (hasCashierShifts) {
    await knex.schema.alterTable('cashier_shifts', (table) => {
      // Add any missing columns for billing enhancements
      table.string('shift_number', 64).nullable();
      table.string('cashier_name', 128).nullable();
      table.decimal('opening_float', 12, 2).nullable().defaultTo(0);
      table.decimal('total_collected_cash', 12, 2).nullable().defaultTo(0);
      table.decimal('total_collected_digital', 12, 2).nullable().defaultTo(0);
      table.decimal('expected_cash_drawer', 12, 2).nullable().defaultTo(0);
      table.decimal('actual_cash_counted', 12, 2).nullable();
      table.decimal('over_short_amount', 12, 2).nullable();
      table.string('supervisor_id', 64).nullable();
      table.string('supervisor_name', 128).nullable();
      table.text('supervisor_notes').nullable();
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasCashierShifts = await knex.schema.hasTable('cashier_shifts');
  if (hasCashierShifts) {
    await knex.schema.alterTable('cashier_shifts', (table) => {
      table.dropColumn('supervisor_notes');
      table.dropColumn('supervisor_name');
      table.dropColumn('supervisor_id');
      table.dropColumn('over_short_amount');
      table.dropColumn('actual_cash_counted');
      table.dropColumn('expected_cash_drawer');
      table.dropColumn('total_collected_digital');
      table.dropColumn('total_collected_cash');
      table.dropColumn('opening_float');
      table.dropColumn('cashier_name');
      table.dropColumn('shift_number');
    });
  }
}
