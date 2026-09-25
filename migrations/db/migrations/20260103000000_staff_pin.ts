import type { Knex } from 'knex';

/**
 * Backs the minimal login pull-forward (Phase 1 Step 3): a staff member's
 * PIN is stored hashed (see server/src/modules/auth/pin.ts), never in
 * plaintext, and is nullable — a staff row created without one just can't
 * log in until an admin sets it via the staff update endpoint.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('staff', (table) => {
    table.text('pin_hash');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('staff', (table) => {
    table.dropColumn('pin_hash');
  });
}
