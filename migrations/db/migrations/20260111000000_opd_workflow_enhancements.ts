import type { Knex } from 'knex';

/**
 * Migration for OPD Workflow Enhancements:
 * Encounter Events, Token Numbers, Payer on Encounter, NEWS2 scores,
 * Addenda, Shift Reconciliation, and Closure Gates.
 */
export async function up(knex: Knex): Promise<void> {
  // 1. Alter opd_visits table
  await knex.schema.alterTable('opd_visits', (table) => {
    table.text('token_number');
    table.text('payer_category').notNullable().defaultTo('cash');
    table.text('insurance_policy_number');
    table.text('insurance_pre_auth_code');
    table.integer('copay_amount_cents').notNullable().defaultTo(0);
    table.integer('news2_score').defaultTo(0);
    table.text('news2_risk');
    table.text('queue_priority').notNullable().defaultTo('routine'); // routine | urgent | stat
    table.jsonb('consultation_addenda').notNullable().defaultTo('[]');
    table.text('closure_notes');
    table.timestamp('lock_leased_until', { useTz: true });
  });

  // 2. Encounter Events Log (Tracking transition timestamps & wait times)
  await knex.schema.createTable('encounter_events', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('encounter_id').notNullable().references('id').inTable('opd_visits').onDelete('CASCADE');
    table.text('from_status');
    table.text('to_status').notNullable();
    table.uuid('actor_id').references('id').inTable('staff');
    table.integer('duration_seconds');
    table.text('notes');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 3. Cashier Shifts (Cash float & end-of-shift reconciliation)
  await knex.schema.createTable('cashier_shifts', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('cashier_id').notNullable().references('id').inTable('staff');
    table.date('shift_date').notNullable();
    table.timestamp('opened_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('closed_at', { useTz: true });
    table.integer('opening_float_cents').notNullable().defaultTo(0);
    table.integer('cash_collected_cents').notNullable().defaultTo(0);
    table.integer('closing_counted_cents').notNullable().defaultTo(0);
    table.integer('variance_cents').notNullable().defaultTo(0);
    table.text('status').notNullable().defaultTo('open'); // open | closed
    table.text('notes');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('cashier_shifts');
  await knex.schema.dropTableIfExists('encounter_events');

  await knex.schema.alterTable('opd_visits', (table) => {
    table.dropColumn('lock_leased_until');
    table.dropColumn('closure_notes');
    table.dropColumn('consultation_addenda');
    table.dropColumn('queue_priority');
    table.dropColumn('news2_risk');
    table.dropColumn('news2_score');
    table.dropColumn('copay_amount_cents');
    table.dropColumn('insurance_pre_auth_code');
    table.dropColumn('insurance_policy_number');
    table.dropColumn('payer_category');
    table.dropColumn('token_number');
  });
}
