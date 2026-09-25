import type { Knex } from 'knex';

/**
 * Backs auto-calculated billing charges (guide Phase 1 step 7): dispensed
 * prescription line items are priced at item_code's unit_price.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('inventory_items', (table) => {
    table.decimal('unit_price', 10, 2).notNullable().defaultTo(0);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('inventory_items', (table) => {
    table.dropColumn('unit_price');
  });
}
