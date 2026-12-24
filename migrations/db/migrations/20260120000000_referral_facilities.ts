import type { Knex } from 'knex';

const DEFAULT_FACILITIES = [
  'Tikur Anbessa Specialized Hospital (TASH)',
  "St. Paul's Hospital Millennium Medical College",
  'Alert Specialized Hospital',
  'Yekatit 12 Hospital Medical College',
  'Zewditu Memorial Hospital',
  'Tirunesh Beijing General Hospital',
  'Ras Desta Damtew Memorial Hospital',
  'Adama Hospital Medical College',
  'Hawassa University Comprehensive Specialized Hospital',
  'Bishoftu General Hospital',
  'Local Woreda / Health Center',
];

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('referral_facilities', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('name').notNullable().unique();
    table.text('facility_type').notNullable().defaultTo('Hospital');
    table.text('phone').nullable();
    table.text('address').nullable();
    table.boolean('active').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex('referral_facilities').insert(
    DEFAULT_FACILITIES.map((name) => ({
      name,
      facility_type: name.includes('Health Center') ? 'Health Center' : 'Hospital',
      active: true,
    })),
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('referral_facilities');
}
