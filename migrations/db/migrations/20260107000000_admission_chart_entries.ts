import type { Knex } from 'knex';

/**
 * Backs nursing/vitals charting and physician rounds (guide Phase 2 step
 * 13) — repeated entries over a multi-day stay, unlike OPD's one-time
 * vitals snapshot, so a growing jsonb array rather than a single field.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('admissions', (table) => {
    table.jsonb('chart_entries').notNullable().defaultTo('[]');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('admissions', (table) => {
    table.dropColumn('chart_entries');
  });
}
