import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  if (!(await knex.schema.hasTable('staff_refresh_tokens'))) {
    await knex.schema.createTable('staff_refresh_tokens', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('staff_id').notNullable().references('id').inTable('staff').onDelete('CASCADE');
      table.string('token_hash', 255).notNullable().unique();
      table.string('family_id', 128).notNullable();
      table.string('device_id', 128).nullable();
      table.string('user_agent', 255).nullable();
      table.string('ip_address', 64).nullable();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table.timestamp('revoked_at', { useTz: true }).nullable();
      table.uuid('replaced_by_token_id').nullable();
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

      table.index(['staff_id', 'expires_at']);
      table.index(['family_id']);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('staff_refresh_tokens');
}
