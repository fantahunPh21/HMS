import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Admission Orders Table
  await knex.schema.createTable('admission_orders', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('order_id', 32).notNullable().unique();
    table.uuid('patient_id').notNullable().references('id').inTable('patients');
    table.string('source_encounter_type', 32).notNullable().defaultTo('opd_visit');
    table.uuid('source_encounter_id').nullable();
    table.uuid('admitting_doctor_id').notNullable().references('id').inTable('staff');
    table.string('primary_diagnosis_code', 32).nullable();
    table.string('primary_diagnosis_name', 255).nullable();
    table.uuid('target_ward_id').nullable().references('id').inTable('departments');
    table.string('target_bed_tier', 32).notNullable().defaultTo('general');
    table.string('urgency', 32).notNullable().defaultTo('routine');
    table.text('clinical_indication').notNullable();
    table.text('special_precautions').nullable();
    table.string('status', 32).notNullable().defaultTo('pending');
    table.timestamps(true, true);
  });

  // 2. Enhance Beds Table
  await knex.schema.alterTable('beds', (table) => {
    table.string('tier', 32).notNullable().defaultTo('general');
    table.boolean('is_isolation').notNullable().defaultTo(false);
    table.uuid('cleaning_assigned_to').nullable().references('id').inTable('staff');
    table.timestamp('cleaning_requested_at', { useTz: true }).nullable();
  });

  // 3. Enhance Admissions Table
  await knex.schema.alterTable('admissions', (table) => {
    table.uuid('admission_order_id').nullable().references('id').inTable('admission_orders');
    table.string('admission_status', 32).notNullable().defaultTo('admitted');
    table.string('discharge_type', 64).nullable();
    table.jsonb('death_details').nullable();
    table.jsonb('clearance_checklist').nullable();
    table.decimal('deposit_amount', 12, 2).notNullable().defaultTo(0);
    table.string('payer_category', 32).notNullable().defaultTo('cash');
  });

  // Partial unique indexes to strictly prevent double-admission of the same patient or bed
  await knex.raw(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_admissions_active_patient
    ON admissions(patient_id)
    WHERE discharge_date IS NULL AND is_deleted = false;
  `);

  await knex.raw(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_admissions_active_bed
    ON admissions(bed_id)
    WHERE discharge_date IS NULL AND is_deleted = false AND bed_id IS NOT NULL;
  `);

  // 4. Bed Stays Table (Tracks bed and ward movements)
  await knex.schema.createTable('bed_stays', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.uuid('ward_id').notNullable().references('id').inTable('departments');
    table.uuid('bed_id').notNullable().references('id').inTable('beds');
    table.timestamp('started_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('ended_at', { useTz: true }).nullable();
    table.text('transfer_reason').nullable();
    table.uuid('sending_confirmed_by').nullable().references('id').inTable('staff');
    table.uuid('receiving_confirmed_by').nullable().references('id').inTable('staff');
    table.timestamps(true, true);
  });

  // 5. Normalized Vitals Observations Table
  await knex.schema.createTable('vitals_observations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.timestamp('observed_at', { useTz: true }).notNullable();
    table.timestamp('recorded_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.uuid('recorded_by').notNullable().references('id').inTable('staff');
    table.jsonb('vitals').notNullable();
    table.jsonb('news2').nullable();
    table.text('notes').nullable();
    table.boolean('is_entered_in_error').notNullable().defaultTo(false);
    table.text('error_reason').nullable();
    table.timestamps(true, true);
  });

  // 6. Normalized Nursing Notes Table
  await knex.schema.createTable('nursing_notes', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.timestamp('recorded_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.uuid('recorded_by').notNullable().references('id').inTable('staff');
    table.string('category', 64).notNullable().defaultTo('routine_care');
    table.text('note').notNullable();
    table.integer('pain_score').nullable();
    table.integer('fluid_intake_ml').nullable();
    table.integer('fluid_output_ml').nullable();
    table.timestamps(true, true);
  });

  // 7. Normalized Doctor Progress Notes Table
  await knex.schema.createTable('progress_notes', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.timestamp('recorded_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.uuid('recorded_by').notNullable().references('id').inTable('staff');
    table.text('subjective').notNullable();
    table.text('objective').notNullable();
    table.text('assessment').notNullable();
    table.text('plan').notNullable();
    table.text('diet_orders').nullable();
    table.string('resuscitation_status', 32).notNullable().defaultTo('full_code');
    table.timestamps(true, true);
  });

  // 8. Inpatient Medication Orders Table
  await knex.schema.createTable('inpatient_medication_orders', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.uuid('item_id').nullable().references('id').inTable('inventory_items');
    table.string('drug_name', 255).notNullable();
    table.string('dosage', 64).notNullable();
    table.string('route', 32).notNullable().defaultTo('oral');
    table.string('frequency', 64).notNullable().defaultTo('TID');
    table.jsonb('schedule_times').nullable();
    table.boolean('is_high_alert').notNullable().defaultTo(false);
    table.boolean('is_prn').notNullable().defaultTo(false);
    table.integer('prn_max_doses_24h').nullable();
    table.uuid('prescribed_by_id').notNullable().references('id').inTable('staff');
    table.timestamp('start_date', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('end_date', { useTz: true }).nullable();
    table.string('status', 32).notNullable().defaultTo('active');
    table.text('discontinue_reason').nullable();
    table.timestamps(true, true);
  });

  // 9. MAR Administrations Table
  await knex.schema.createTable('mar_administrations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('admission_id').notNullable().references('id').inTable('admissions').onDelete('CASCADE');
    table.uuid('order_id').notNullable().references('id').inTable('inpatient_medication_orders').onDelete('CASCADE');
    table.string('drug_name', 255).notNullable();
    table.timestamp('scheduled_time', { useTz: true }).notNullable();
    table.string('status', 32).notNullable().defaultTo('scheduled');
    table.timestamp('administered_at', { useTz: true }).nullable();
    table.uuid('administered_by_id').nullable().references('id').inTable('staff');
    table.string('batch_number', 64).nullable();
    table.uuid('stock_location_id').nullable().references('id').inTable('pharmacy_stores');
    table.string('dose_given', 64).nullable();
    table.text('reason_held_or_refused').nullable();
    table.uuid('co_signed_by_id').nullable().references('id').inTable('staff');
    table.timestamps(true, true);
  });

  // 10. IPD Handovers Table (SBAR)
  await knex.schema.createTable('ipd_handovers', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('ward_id').notNullable().references('id').inTable('departments');
    table.string('shift_date', 32).notNullable();
    table.string('shift_type', 32).notNullable();
    table.uuid('handover_from_staff_id').notNullable().references('id').inTable('staff');
    table.uuid('handover_to_staff_id').nullable().references('id').inTable('staff');
    table.text('situation').notNullable();
    table.text('background').notNullable();
    table.text('assessment').notNullable();
    table.text('recommendation').notNullable();
    table.jsonb('flagged_patient_ids').nullable();
    table.timestamp('acknowledged_at', { useTz: true }).nullable();
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('ipd_handovers');
  await knex.schema.dropTableIfExists('mar_administrations');
  await knex.schema.dropTableIfExists('inpatient_medication_orders');
  await knex.schema.dropTableIfExists('progress_notes');
  await knex.schema.dropTableIfExists('nursing_notes');
  await knex.schema.dropTableIfExists('vitals_observations');
  await knex.schema.dropTableIfExists('bed_stays');

  await knex.raw('DROP INDEX IF EXISTS idx_admissions_active_bed;');
  await knex.raw('DROP INDEX IF EXISTS idx_admissions_active_patient;');

  await knex.schema.alterTable('admissions', (table) => {
    table.dropColumn('payer_category');
    table.dropColumn('deposit_amount');
    table.dropColumn('clearance_checklist');
    table.dropColumn('death_details');
    table.dropColumn('discharge_type');
    table.dropColumn('admission_status');
    table.dropColumn('admission_order_id');
  });

  await knex.schema.alterTable('beds', (table) => {
    table.dropColumn('cleaning_requested_at');
    table.dropColumn('cleaning_assigned_to');
    table.dropColumn('is_isolation');
    table.dropColumn('tier');
  });

  await knex.schema.dropTableIfExists('admission_orders');
}
