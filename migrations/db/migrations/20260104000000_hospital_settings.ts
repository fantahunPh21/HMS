import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('hospital_settings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('hospital_name').notNullable().defaultTo('Primary Hospital');
    table.text('hospital_subtitle').notNullable().defaultTo('Ministry of Health — Ethiopia');
    table.text('facility_code').notNullable().defaultTo('F-ETH-001');
    table.text('logo_url');
    table.text('phone').defaultTo('+251 11 000 0000');
    table.text('email').defaultTo('info@hospital.gov.et');
    table.text('address').defaultTo('Central District, Addis Ababa, Ethiopia');
    table.text('region').defaultTo('Addis Ababa');
    table.text('woreda').defaultTo('Woreda 03');
    table.text('currency_code').notNullable().defaultTo('ETB');
    table.decimal('opd_consultation_fee', 10, 2).notNullable().defaultTo(100.00);
    table.text('receipt_header_text').defaultTo('Official Patient Medical Receipt');
    table.text('receipt_footer_text').defaultTo('Thank you for choosing our hospital. Keep this receipt for reference.');
    table.integer('offline_sync_interval_seconds').notNullable().defaultTo(30);
    table.integer('version').notNullable().defaultTo(1);
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('hospital_settings');
}
