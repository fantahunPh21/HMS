import type { Knex } from 'knex';

/**
 * Migration for Enhanced Patient Registration, 3-Part Naming, Structured Allergies,
 * Unidentified Fast-Track, Merges, and Access Audits.
 */
export async function up(knex: Knex): Promise<void> {
  // 1. Alter patients table with expanded fields
  await knex.schema.alterTable('patients', (table) => {
    table.text('first_name');
    table.text('father_name');
    table.text('grandfather_name');
    table.text('full_name_amharic');
    table.boolean('is_unidentified').notNullable().defaultTo(false);
    table.text('unidentified_identifier');
    table.boolean('dob_estimated').notNullable().defaultTo(false);
    table.text('ethiopian_dob');
    table.text('allergy_status').notNullable().defaultTo('unknown'); // no_known_allergies | unknown | listed
    table.jsonb('allergies_list').notNullable().defaultTo('[]');
    table.text('guardian_name');
    table.text('guardian_phone');
    table.text('guardian_relationship');
    table.text('national_id_type');
    table.text('national_id_number');
    table.boolean('treatment_consent').notNullable().defaultTo(true);
    table.boolean('sms_consent').notNullable().defaultTo(true);
    table.text('patient_status').notNullable().defaultTo('active'); // active | deceased | merged | inactive
    table.uuid('merged_into_patient_id').references('id').inTable('patients');
    table.jsonb('alias_mrns').notNullable().defaultTo('[]');
    table.boolean('is_confidential').notNullable().defaultTo(false);
    table.text('phone_owner').notNullable().defaultTo('self'); // self | guardian_parent | spouse | neighbor_relative | other
  });

  // 2. Patient Merges History Table
  await knex.schema.createTable('patient_merges', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('survivor_patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
    table.uuid('retired_patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
    table.text('retired_mrn').notNullable();
    table.text('reason').notNullable();
    table.uuid('merged_by').notNullable().references('id').inTable('staff');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 3. Patient Access & Break-Glass Audit Logs
  await knex.schema.createTable('patient_access_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('patient_id').references('id').inTable('patients').onDelete('CASCADE');
    table.uuid('actor_id').notNullable().references('id').inTable('staff');
    table.text('action').notNullable(); // search | view_record | break_glass_override
    table.text('reason');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('patient_access_logs');
  await knex.schema.dropTableIfExists('patient_merges');

  await knex.schema.alterTable('patients', (table) => {
    table.dropColumn('phone_owner');
    table.dropColumn('is_confidential');
    table.dropColumn('alias_mrns');
    table.dropColumn('merged_into_patient_id');
    table.dropColumn('patient_status');
    table.dropColumn('sms_consent');
    table.dropColumn('treatment_consent');
    table.dropColumn('national_id_number');
    table.dropColumn('national_id_type');
    table.dropColumn('guardian_relationship');
    table.dropColumn('guardian_phone');
    table.dropColumn('guardian_name');
    table.dropColumn('allergies_list');
    table.dropColumn('allergy_status');
    table.dropColumn('ethiopian_dob');
    table.dropColumn('dob_estimated');
    table.dropColumn('unidentified_identifier');
    table.dropColumn('is_unidentified');
    table.dropColumn('full_name_amharic');
    table.dropColumn('grandfather_name');
    table.dropColumn('father_name');
    table.dropColumn('first_name');
  });
}
