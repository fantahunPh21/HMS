import type { Knex } from 'knex';

/**
 * Backs server/src/db/sequences.ts's atomic per-(prefix, year) counter used
 * to allocate MRNs and other document IDs (HMS-<PREFIX>-<YYYY>-#####), per
 * guide Section 5/6 step 2.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('id_sequences', (table) => {
    table.text('prefix').notNullable();
    table.integer('year').notNullable();
    table.integer('next_value').notNullable().defaultTo(1);
    table.primary(['prefix', 'year']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('id_sequences');
}
