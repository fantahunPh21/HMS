import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Create outbox_events table for transactional event-driven consistency
  const hasOutbox = await knex.schema.hasTable('outbox_events');
  if (!hasOutbox) {
    await knex.schema.createTable('outbox_events', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('event_type', 64).notNullable();
      table.string('aggregate_type', 64).notNullable();
      table.string('aggregate_id', 64).notNullable();
      table.uuid('patient_id').nullable().references('id').inTable('patients');
      table.uuid('encounter_id').nullable();
      table.string('correlation_id', 64).notNullable();
      table.jsonb('payload').notNullable();
      table.string('status', 32).notNullable().defaultTo('pending');
      table.text('error').nullable();
      table.timestamp('processed_at').nullable();
      table.timestamps(true, true);

      table.index(['status', 'created_at']);
      table.index(['patient_id']);
      table.index(['correlation_id']);
    });
  }

  // 2. Create tasks table for handoff tracking and closure gates
  const hasTasks = await knex.schema.hasTable('tasks');
  if (!hasTasks) {
    await knex.schema.createTable('tasks', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('task_number', 64).notNullable().unique();
      table.string('type', 64).notNullable();
      table.string('title', 255).notNullable();
      table.uuid('patient_id').notNullable().references('id').inTable('patients');
      table.uuid('encounter_id').nullable();
      table.string('order_id', 64).nullable();
      table.string('owner_role', 64).notNullable().defaultTo('Any');
      table.uuid('assigned_to').nullable().references('id').inTable('staff');
      table.string('priority', 32).notNullable().defaultTo('routine');
      table.timestamp('due_at').nullable();
      table.string('status', 32).notNullable().defaultTo('open');
      table.string('escalated_to_role', 64).nullable();
      table.timestamp('escalated_at').nullable();
      table.boolean('is_blocking_closure').notNullable().defaultTo(false);
      table.text('resolution_notes').nullable();
      table.jsonb('payload').nullable();
      table.timestamp('completed_at').nullable();
      table.timestamps(true, true);

      table.index(['status', 'owner_role']);
      table.index(['patient_id', 'encounter_id']);
      table.index(['is_blocking_closure', 'status']);
    });
  }

  // 3. Ensure spine linking columns on admissions
  const hasSourceEnc = await knex.schema.hasColumn('admissions', 'source_encounter_id');
  if (!hasSourceEnc) {
    await knex.schema.alterTable('admissions', (table) => {
      table.uuid('source_encounter_id').nullable();
      table.string('episode_id', 64).nullable();
    });
  }

  // 4. Ensure previous_encounter_id on opd_visits
  const hasPrevEnc = await knex.schema.hasColumn('opd_visits', 'previous_encounter_id');
  if (!hasPrevEnc) {
    await knex.schema.alterTable('opd_visits', (table) => {
      table.uuid('previous_encounter_id').nullable();
      table.string('episode_id', 64).nullable();
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('tasks');
  await knex.schema.dropTableIfExists('outbox_events');
}
