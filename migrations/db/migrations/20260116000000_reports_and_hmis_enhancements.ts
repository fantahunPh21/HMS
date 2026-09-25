import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Update hmis_exports table
  await knex.schema.alterTable('hmis_exports', (table) => {
    table.string('ethiopian_period', 32).nullable();
    table.string('status', 32).notNullable().defaultTo('approved');
    table.integer('version').notNullable().defaultTo(1);
    table.string('checksum', 64).nullable();
    table.uuid('approver_id').nullable().references('id').inTable('staff');
    table.timestamp('approved_at').nullable();
    table.decimal('completeness_score', 5, 2).nullable().defaultTo(100.0);
    table.boolean('is_closed').notNullable().defaultTo(false);
    table.jsonb('validation_errors').nullable();
  });

  // 2. Create hmis_indicator_mappings table for DHIS2 custom element mappings
  const hasMappingsTable = await knex.schema.hasTable('hmis_indicator_mappings');
  if (!hasMappingsTable) {
    await knex.schema.createTable('hmis_indicator_mappings', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('indicator_code', 64).notNullable().unique();
      table.string('dhis2_data_element_uid', 64).notNullable();
      table.string('dhis2_category_option_combo_uid', 64).notNullable().defaultTo('HllvX50cXC0');
      table.string('name', 128).notNullable();
      table.string('category', 32).notNullable();
      table.timestamps(true, true);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('hmis_indicator_mappings');
  await knex.schema.alterTable('hmis_exports', (table) => {
    table.dropColumn('ethiopian_period');
    table.dropColumn('status');
    table.dropColumn('version');
    table.dropColumn('checksum');
    table.dropColumn('approver_id');
    table.dropColumn('approved_at');
    table.dropColumn('completeness_score');
    table.dropColumn('is_closed');
    table.dropColumn('validation_errors');
  });
}
