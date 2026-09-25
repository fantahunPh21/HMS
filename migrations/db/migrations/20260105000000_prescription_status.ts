import type { Knex } from 'knex';

/**
 * Backs prescription intake/dispense (guide Phase 1 step 5): pending ->
 * dispensed, driven by server/src/modules/prescriptions/service.ts.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('prescriptions', (table) => {
    table.text('status').notNullable().defaultTo('pending');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('prescriptions', (table) => {
    table.dropColumn('status');
  });
}
