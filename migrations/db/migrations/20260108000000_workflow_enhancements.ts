import type { Knex } from 'knex';

/**
 * Adds fields supporting the multi-user queue claim lock pattern and
 * extended lab workflow (maker-checker, priority, rejection reason, reviewer)
 * per docs/WORKFLOW_DESIGN.md.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('opd_visits', (table) => {
    table.uuid('claimed_by').references('id').inTable('staff');
    table.timestamp('claimed_at', { useTz: true });
  });

  await knex.schema.alterTable('lab_orders', (table) => {
    table.text('priority').notNullable().defaultTo('routine');
    table.text('reason');
    table.text('accession_id');
    table.text('rejection_reason');
    table.uuid('entered_by').references('id').inTable('staff');
    table.uuid('verified_by').references('id').inTable('staff');
    table.uuid('reviewed_by').references('id').inTable('staff');
    table.uuid('claimed_by').references('id').inTable('staff');
    table.timestamp('claimed_at', { useTz: true });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('lab_orders', (table) => {
    table.dropColumn('claimed_at');
    table.dropColumn('claimed_by');
    table.dropColumn('reviewed_by');
    table.dropColumn('verified_by');
    table.dropColumn('entered_by');
    table.dropColumn('rejection_reason');
    table.dropColumn('accession_id');
    table.dropColumn('reason');
    table.dropColumn('priority');
  });

  await knex.schema.alterTable('opd_visits', (table) => {
    table.dropColumn('claimed_at');
    table.dropColumn('claimed_by');
  });
}
