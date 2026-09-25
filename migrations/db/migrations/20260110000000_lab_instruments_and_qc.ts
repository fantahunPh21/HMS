import type { Knex } from 'knex';

/**
 * Migration for Laboratory Equipment Integration, Quality Control (QC),
 * Specimen Chain of Custody, and Specialized Disciplines.
 * Per docs/LAB_INSTRUMENT_MODULE_DESIGN.md
 */
export async function up(knex: Knex): Promise<void> {
  // 1. Lab Instruments Master
  await knex.schema.createTable('lab_instruments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('instrument_code').notNullable().unique();
    table.text('name').notNullable();
    table.text('make').notNullable();
    table.text('model').notNullable();
    table.text('serial_number').notNullable();
    table.text('department').notNullable().defaultTo('hematology');
    table.text('bench_location').notNullable();
    table.text('connectivity_type').notNullable().defaultTo('bidirectional');
    table.text('protocol').notNullable().defaultTo('hl7');
    table.text('status').notNullable().defaultTo('active'); // active | maintenance | out_of_service | calibration_due
    table.integer('capacity_tests_per_hour').notNullable().defaultTo(60);
    table.text('ip_address');
    table.integer('port');
    table.text('vendor_contact');
    table.date('next_service_date');
    table.date('warranty_expiry');
    table.integer('version').notNullable().defaultTo(1);
    table.boolean('is_deleted').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 2. Test-to-Instrument Mappings & Method-Specific Reference Ranges
  await knex.schema.createTable('lab_test_instrument_mappings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('test_type').notNullable();
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('method_name').notNullable();
    table.text('instrument_test_code').notNullable();
    table.text('units').notNullable();
    table.integer('decimal_precision').notNullable().defaultTo(1);
    table.decimal('ref_range_low', 12, 3);
    table.decimal('ref_range_high', 12, 3);
    table.text('ref_range_text');
    table.decimal('critical_low', 12, 3);
    table.decimal('critical_high', 12, 3);
    table.boolean('is_primary').notNullable().defaultTo(true);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 3. Quality Control (QC) Materials Master
  await knex.schema.createTable('qc_materials', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('lot_number').notNullable();
    table.text('control_name').notNullable();
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('test_type').notNullable();
    table.text('level').notNullable(); // level_1_low | level_2_normal | level_3_high
    table.decimal('target_mean', 12, 3).notNullable();
    table.decimal('target_sd', 12, 3).notNullable();
    table.date('expiry_date').notNullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 4. QC Runs & Westgard Violations
  await knex.schema.createTable('qc_runs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('qc_material_id').notNullable().references('id').inTable('qc_materials').onDelete('CASCADE');
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('test_type').notNullable();
    table.decimal('observed_value', 12, 3).notNullable();
    table.decimal('z_score', 8, 2).notNullable();
    table.text('status').notNullable(); // passed | warning | rejected
    table.text('violated_rule'); // 1_2s | 1_3s | 2_2s | R_4s | 4_1s | 10_x
    table.text('corrective_action');
    table.uuid('technician_id').notNullable().references('id').inTable('staff');
    table.uuid('verified_by').references('id').inTable('staff');
    table.timestamp('run_timestamp', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 5. Specimen Tracking & Chain of Custody
  await knex.schema.createTable('specimen_tracking', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('specimen_id').notNullable().unique();
    table.uuid('order_id').notNullable().references('id').inTable('lab_orders').onDelete('CASCADE');
    table.uuid('parent_specimen_id').references('id').inTable('specimen_tracking');
    table.text('sample_type').notNullable(); // whole_blood | serum | plasma | urine | sputum | swab
    table.text('storage_location');
    table.text('rack_id');
    table.text('rack_position');
    table.text('hemolysis_index');
    table.text('lipemia_index');
    table.text('icterus_index');
    table.text('current_status').notNullable().defaultTo('collected');
    table.timestamp('collected_at', { useTz: true });
    table.timestamp('received_at', { useTz: true });
    table.timestamp('expires_at', { useTz: true });
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 6. Specimen Scan Events Log
  await knex.schema.createTable('specimen_events', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('specimen_id').notNullable().references('id').inTable('specimen_tracking').onDelete('CASCADE');
    table.text('event').notNullable();
    table.text('location');
    table.uuid('operator_id').notNullable().references('id').inTable('staff');
    table.text('notes');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 7. On-Board Instrument Reagent Tracking
  await knex.schema.createTable('instrument_reagent_lots', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('reagent_name').notNullable();
    table.text('lot_number').notNullable();
    table.date('expiry_date').notNullable();
    table.integer('initial_tests').notNullable().defaultTo(100);
    table.integer('tests_remaining').notNullable().defaultTo(100);
    table.text('status').notNullable().defaultTo('active'); // active | low | expired | depleted
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 8. Instrument Maintenance & Calibration Logs
  await knex.schema.createTable('instrument_maintenance_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('task_type').notNullable(); // daily | weekly | monthly | calibration | breakdown
    table.text('task_name').notNullable();
    table.text('status').notNullable().defaultTo('passed'); // passed | failed | in_progress
    table.uuid('performed_by').notNullable().references('id').inTable('staff');
    table.text('notes');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 9. Microbiology & Antibiotic Susceptibility Testing (AST)
  await knex.schema.createTable('microbiology_cultures', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('order_id').notNullable().references('id').inTable('lab_orders').onDelete('CASCADE');
    table.uuid('specimen_id').references('id').inTable('specimen_tracking');
    table.text('stage').notNullable().defaultTo('specimen_planted');
    table.text('organism_identified');
    table.text('colony_count');
    table.text('preliminary_report');
    table.text('final_report');
    table.jsonb('sensitivities').notNullable().defaultTo('[]'); // [{ antibiotic, mic_value, susceptibility }]
    table.uuid('technician_id').notNullable().references('id').inTable('staff');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 10. Interface Messages Queue & Raw Log
  await knex.schema.createTable('interface_messages', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('instrument_id').notNullable().references('id').inTable('lab_instruments').onDelete('CASCADE');
    table.text('direction').notNullable().defaultTo('inbound');
    table.text('protocol').notNullable().defaultTo('hl7');
    table.text('raw_payload').notNullable();
    table.text('parsed_status').notNullable().defaultTo('success');
    table.text('specimen_barcode');
    table.text('error_details');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // 11. Extend lab_orders with Instrument & Smarter Result Details
  await knex.schema.alterTable('lab_orders', (table) => {
    table.uuid('instrument_id').references('id').inTable('lab_instruments');
    table.text('method_name');
    table.decimal('dilution_factor', 8, 2).defaultTo(1.0);
    table.boolean('is_auto_verified').notNullable().defaultTo(false);
    table.boolean('is_rerun').notNullable().defaultTo(false);
    table.text('analyzer_flags');
    table.text('delta_flag');
    table.text('calculated_formula');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('lab_orders', (table) => {
    table.dropColumn('calculated_formula');
    table.dropColumn('delta_flag');
    table.dropColumn('analyzer_flags');
    table.dropColumn('is_rerun');
    table.dropColumn('is_auto_verified');
    table.dropColumn('dilution_factor');
    table.dropColumn('method_name');
    table.dropColumn('instrument_id');
  });

  await knex.schema.dropTableIfExists('interface_messages');
  await knex.schema.dropTableIfExists('microbiology_cultures');
  await knex.schema.dropTableIfExists('instrument_maintenance_logs');
  await knex.schema.dropTableIfExists('instrument_reagent_lots');
  await knex.schema.dropTableIfExists('specimen_events');
  await knex.schema.dropTableIfExists('specimen_tracking');
  await knex.schema.dropTableIfExists('qc_runs');
  await knex.schema.dropTableIfExists('qc_materials');
  await knex.schema.dropTableIfExists('lab_test_instrument_mappings');
  await knex.schema.dropTableIfExists('lab_instruments');
}
