import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Curated Patient Problems (distinct from encounter diagnoses)
  if (!(await knex.schema.hasTable('patient_problems'))) {
    await knex.schema.createTable('patient_problems', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('diagnosis_code', 32).notNullable();
      table.string('diagnosis_title', 255).notNullable();
      table.string('status', 32).notNullable().defaultTo('active'); // active, chronic, resolved, ruled_out
      table.string('verification_status', 32).notNullable().defaultTo('confirmed'); // confirmed, suspected, provisional
      table.date('onset_date').nullable();
      table.date('resolved_date').nullable();
      table.string('recorded_by', 64).notNullable();
      table.string('author_name', 128).nullable();
      table.text('notes').nullable();
      table.boolean('is_deleted').notNullable().defaultTo(false);
      table.timestamps(true, true);

      table.index(['patient_id', 'status']);
      table.index(['patient_id', 'diagnosis_code']);
    });
  }

  // 2. Patient Identifiers (indexed for fast cross-reference & MRN alias resolution)
  if (!(await knex.schema.hasTable('patient_identifiers'))) {
    await knex.schema.createTable('patient_identifiers', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('identifier_type', 64).notNullable(); // mrn, national_id_fayda, passport, kebele_id, retired_mrn, barcode_wristband
      table.string('identifier_value', 128).notNullable();
      table.boolean('is_primary').notNullable().defaultTo(false);
      table.string('status', 32).notNullable().defaultTo('active'); // active, retired, replaced
      table.timestamps(true, true);

      table.index(['identifier_value']);
      table.index(['patient_id', 'identifier_type']);
    });
  }

  // 3. Granular Row-Level Merge Repointing Log (for 100% reversible unmerge)
  if (!(await knex.schema.hasTable('patient_merge_items'))) {
    await knex.schema.createTable('patient_merge_items', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('merge_id').nullable();
      table.uuid('survivor_patient_id').notNullable();
      table.uuid('retired_patient_id').notNullable();
      table.string('table_name', 64).notNullable();
      table.string('record_id', 128).notNullable();
      table.timestamps(true, true);

      table.index(['survivor_patient_id', 'retired_patient_id']);
    });
  }

  // 4. Clinical Notes & Addenda (with draft/signed/amended lifecycle)
  if (!(await knex.schema.hasTable('clinical_notes'))) {
    await knex.schema.createTable('clinical_notes', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('encounter_type', 32).notNullable().defaultTo('general'); // opd, ipd, emergency, general
      table.string('encounter_id', 128).nullable();
      table.string('title', 255).notNullable();
      table.string('note_type', 64).notNullable().defaultTo('soap_progress');
      table.text('content').notNullable();
      table.string('status', 32).notNullable().defaultTo('signed'); // draft, signed, amended, entered_in_error
      table.string('author_id', 64).notNullable();
      table.string('author_name', 128).notNullable();
      table.string('author_role', 64).notNullable();
      table.timestamp('signed_at').nullable();
      table.string('signed_by', 64).nullable();
      table.text('amended_reason').nullable();
      table.boolean('is_sensitive').notNullable().defaultTo(false);
      table.string('sensitive_category', 64).nullable(); // hiv, mental_health, tb, reproductive, general
      table.boolean('is_deleted').notNullable().defaultTo(false);
      table.timestamps(true, true);

      table.index(['patient_id', 'created_at']);
    });
  }

  if (!(await knex.schema.hasTable('clinical_note_addenda'))) {
    await knex.schema.createTable('clinical_note_addenda', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('note_id').notNullable().references('id').inTable('clinical_notes').onDelete('CASCADE');
      table.string('added_by', 64).notNullable();
      table.string('author_name', 128).nullable();
      table.text('content').notNullable();
      table.timestamps(true, true);

      table.index(['note_id', 'created_at']);
    });
  }

  // 5. Patient Immunizations
  if (!(await knex.schema.hasTable('patient_immunizations'))) {
    await knex.schema.createTable('patient_immunizations', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('vaccine_name', 128).notNullable();
      table.integer('dose_number').notNullable().defaultTo(1);
      table.string('batch_number', 64).nullable();
      table.timestamp('administered_at').notNullable().defaultTo(knex.fn.now());
      table.string('administered_by', 128).notNullable();
      table.string('facility_name', 128).nullable();
      table.date('next_due_date').nullable();
      table.text('notes').nullable();
      table.boolean('is_deleted').notNullable().defaultTo(false);
      table.timestamps(true, true);

      table.index(['patient_id', 'administered_at']);
    });
  }

  // 6. Patient Past History (Medical, Surgical, Family, Social, Obstetric)
  if (!(await knex.schema.hasTable('patient_past_history'))) {
    await knex.schema.createTable('patient_past_history', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('category', 64).notNullable(); // medical, surgical, family, social, obstetric
      table.string('condition_or_procedure', 255).notNullable();
      table.string('onset_year', 16).nullable();
      table.text('notes').nullable();
      table.string('recorded_by', 128).notNullable();
      table.boolean('is_deleted').notNullable().defaultTo(false);
      table.timestamps(true, true);

      table.index(['patient_id', 'category']);
    });
  }

  // 7. Patient Care Alerts (Isolation, Resuscitation / Code, Fall Risk, etc.)
  if (!(await knex.schema.hasTable('patient_care_alerts'))) {
    await knex.schema.createTable('patient_care_alerts', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('category', 64).notNullable(); // isolation, resuscitation_code, fall_risk, pressure_ulcer_risk, allergy_critical, sensitive_record
      table.string('severity', 32).notNullable().defaultTo('medium'); // low, medium, high, critical
      table.string('title', 255).notNullable();
      table.text('details').nullable();
      table.boolean('is_active').notNullable().defaultTo(true);
      table.timestamps(true, true);

      table.index(['patient_id', 'is_active']);
    });
  }

  // 8. Chart Access & Break-Glass Audit Logs
  if (!(await knex.schema.hasTable('chart_access_logs'))) {
    await knex.schema.createTable('chart_access_logs', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('patient_id').notNullable().references('id').inTable('patients').onDelete('CASCADE');
      table.string('user_id', 64).notNullable();
      table.string('user_name', 128).notNullable();
      table.string('user_role', 64).notNullable();
      table.string('section_accessed', 64).notNullable();
      table.text('reason').nullable();
      table.boolean('is_break_glass').notNullable().defaultTo(false);
      table.timestamps(true, true);

      table.index(['patient_id', 'created_at']);
      table.index(['user_id', 'created_at']);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('chart_access_logs');
  await knex.schema.dropTableIfExists('patient_care_alerts');
  await knex.schema.dropTableIfExists('patient_past_history');
  await knex.schema.dropTableIfExists('patient_immunizations');
  await knex.schema.dropTableIfExists('clinical_note_addenda');
  await knex.schema.dropTableIfExists('clinical_notes');
  await knex.schema.dropTableIfExists('patient_merge_items');
  await knex.schema.dropTableIfExists('patient_identifiers');
  await knex.schema.dropTableIfExists('patient_problems');
}
