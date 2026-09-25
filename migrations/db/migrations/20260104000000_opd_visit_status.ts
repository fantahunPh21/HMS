import type { Knex } from 'knex';

/**
 * Backs the OPD queue view (guide Phase 1 step 4): waiting -> in_consultation
 * -> completed, driven by check-in / vitals-entry / consultation actions in
 * server/src/modules/opdVisits/service.ts.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('opd_visits', (table) => {
    table.text('status').notNullable().defaultTo('waiting');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('opd_visits', (table) => {
    table.dropColumn('status');
  });
}
