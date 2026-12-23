import type { Knex } from 'knex';

/**
 * Minimal master data per the guide's Section 3 (`npm run seed`): department
 * types, a handful of sample drugs, beds, and ICD-10 codes. This is sample
 * data only — the real drug list and ICD-10 set are a later data-loading
 * task, not part of scaffolding. inventory_items/beds rows here double as
 * smoke-test fixtures for the pharmacy/ward stub routes. Beds are seeded
 * rather than created via an API endpoint — physical bed inventory is
 * static reference data, same framing as departments, and the guide's
 * step 12/13 scope is using beds (ward dashboard, admission), not managing
 * bed master data through a screen.
 */
export async function seed(knex: Knex): Promise<void> {
  if (await knex.schema.hasTable('refunds')) await knex('refunds').del();
  if (await knex.schema.hasTable('payments')) await knex('payments').del();
  if (await knex.schema.hasTable('invoices')) await knex('invoices').del();
  if (await knex.schema.hasTable('charges')) await knex('charges').del();
  if (await knex.schema.hasTable('cashier_shifts')) await knex('cashier_shifts').del();
  if (await knex.schema.hasTable('tasks')) await knex('tasks').del();
  if (await knex.schema.hasTable('outbox_events')) await knex('outbox_events').del();
  if (await knex.schema.hasTable('hmis_exports')) await knex('hmis_exports').del();
  if (await knex.schema.hasTable('encounter_events')) await knex('encounter_events').del();
  if (await knex.schema.hasTable('prescriptions')) await knex('prescriptions').del();
  if (await knex.schema.hasTable('lab_orders')) await knex('lab_orders').del();
  if (await knex.schema.hasTable('opd_visits')) await knex('opd_visits').del();
  if (await knex.schema.hasTable('referrals')) await knex('referrals').del();
  if (await knex.schema.hasTable('bed_stays')) await knex('bed_stays').del();
  if (await knex.schema.hasTable('admission_orders')) await knex('admission_orders').del();
  if (await knex.schema.hasTable('admissions')) await knex('admissions').del();
  if (await knex.schema.hasTable('beds')) await knex('beds').del();

  await knex('microbiology_cultures').del();
  await knex('specimen_events').del();
  await knex('specimen_tracking').del();
  await knex('qc_runs').del();
  await knex('qc_materials').del();
  await knex('instrument_reagent_lots').del();
  await knex('instrument_maintenance_logs').del();
  await knex('lab_test_instrument_mappings').del();
  await knex('lab_instruments').del();
  await knex('item_batches').del();
  await knex('stock_issue_vouchers').del();
  await knex('indents').del();
  await knex('pharmacy_stores').del();
  await knex('inventory_items').del();
  await knex('departments').del();

  const departments = await knex('departments')
    .insert([
      { name: 'Outpatient Department', type: 'OPD' },
      { name: 'General Ward', type: 'Ward' },
      { name: 'Laboratory', type: 'Lab' },
      { name: 'Pharmacy', type: 'Pharmacy' },
      { name: 'Billing', type: 'Billing' },
    ])
    .returning(['id', 'type']);

  const ward = departments.find((d) => d.type === 'Ward');
  if (ward) {
    await knex('beds').insert([
      { bed_id: 'WARD-BED-01', ward_id: ward.id },
      { bed_id: 'WARD-BED-02', ward_id: ward.id },
      { bed_id: 'WARD-BED-03', ward_id: ward.id },
      { bed_id: 'WARD-BED-04', ward_id: ward.id },
    ]);
  }

  await knex('inventory_items').insert([
    {
      item_code: 'DRUG-0001',
      name: 'Amoxicillin 500mg',
      unit: 'capsule',
      stock_qty: 200,
      reorder_level: 50,
      unit_price: 2.5,
    },
    {
      item_code: 'DRUG-0002',
      name: 'Paracetamol 500mg',
      unit: 'tablet',
      stock_qty: 500,
      reorder_level: 100,
      unit_price: 1,
    },
    {
      item_code: 'DRUG-0003',
      name: 'Oral Rehydration Salts',
      unit: 'sachet',
      stock_qty: 300,
      reorder_level: 75,
      unit_price: 5,
    },
  ]);

  // Pharmacy Stores per docs/PHARMACY_MODULE_DESIGN.md
  await knex('pharmacy_stores').del();
  const stores = await knex('pharmacy_stores')
    .insert([
      { code: 'STORE-MAIN', name: 'Main Pharmacy Store', store_type: 'main_store', is_cold_chain: false },
      { code: 'STORE-OPD', name: 'OPD Dispensing Counter', store_type: 'opd_counter', is_cold_chain: false },
      { code: 'STORE-IPD', name: 'IPD / Ward Pharmacy', store_type: 'ipd_pharmacy', is_cold_chain: false },
      { code: 'STORE-WARD1', name: 'General Ward Sub-store', store_type: 'ward_substore', is_cold_chain: false },
      { code: 'STORE-CRASH', name: 'Emergency Crash Cart', store_type: 'crash_cart', is_cold_chain: false },
      { code: 'STORE-QUAR', name: 'Quarantine & Returns', store_type: 'quarantine', is_cold_chain: true },
    ])
    .returning(['id', 'code']);

  const mainStore = stores.find((s) => s.code === 'STORE-MAIN');

  // Item Batches with different expiry bands for FEFO and near-expiry demo
  if (mainStore) {
    await knex('item_batches').del();
    await knex('item_batches').insert([
      {
        item_code: 'DRUG-0001',
        batch_number: 'AMX-2026-A1',
        expiry_date: '2027-08-31', // Normal (> 180 days)
        cost_price: 1.8,
        selling_price: 2.5,
        status: 'available',
        stock_qty: 150,
        store_id: mainStore.id,
      },
      {
        item_code: 'DRUG-0001',
        batch_number: 'AMX-2025-X9',
        expiry_date: '2026-11-15', // Amber (~50 days)
        cost_price: 1.8,
        selling_price: 2.5,
        status: 'available',
        stock_qty: 50,
        store_id: mainStore.id,
      },
      {
        item_code: 'DRUG-0002',
        batch_number: 'PAR-2027-B3',
        expiry_date: '2027-12-31', // Normal
        cost_price: 0.6,
        selling_price: 1.0,
        status: 'available',
        stock_qty: 400,
        store_id: mainStore.id,
      },
      {
        item_code: 'DRUG-0002',
        batch_number: 'PAR-2026-E2',
        expiry_date: '2026-10-10', // Red (< 30 days)
        cost_price: 0.6,
        selling_price: 1.0,
        status: 'available',
        stock_qty: 100,
        store_id: mainStore.id,
      },
      {
        item_code: 'DRUG-0003',
        batch_number: 'ORS-2026-O1',
        expiry_date: '2027-06-30', // Normal
        cost_price: 3.5,
        selling_price: 5.0,
        status: 'available',
        stock_qty: 300,
        store_id: mainStore.id,
      },
    ]);
  }

  // Laboratory Instruments Master per docs/LAB_INSTRUMENT_MODULE_DESIGN.md
  await knex('lab_instruments').del();
  const instruments = await knex('lab_instruments')
    .insert([
      {
        instrument_code: 'INST-HEM-01',
        name: 'Sysmex XN-550 Hematology Analyzer',
        make: 'Sysmex Corporation',
        model: 'XN-550',
        serial_number: 'SYX-550-9821',
        department: 'hematology',
        bench_location: 'Hematology Bench A',
        connectivity_type: 'bidirectional',
        protocol: 'hl7',
        status: 'active',
        capacity_tests_per_hour: 60,
        ip_address: '192.168.10.50',
        port: 5000,
        vendor_contact: 'Sysmex Medical Support (+251-11-555-0199)',
        next_service_date: '2026-12-15',
        warranty_expiry: '2028-06-30',
      },
      {
        instrument_code: 'INST-BIO-01',
        name: 'Roche Cobas c311 Clinical Chemistry',
        make: 'Roche Diagnostics',
        model: 'Cobas c311',
        serial_number: 'RCH-311-4012',
        department: 'biochemistry',
        bench_location: 'Chemistry Bench B',
        connectivity_type: 'bidirectional',
        protocol: 'astm_lis2',
        status: 'active',
        capacity_tests_per_hour: 120,
        ip_address: '192.168.10.51',
        port: 5001,
        vendor_contact: 'Roche Diagnostics Service (+251-11-555-0200)',
        next_service_date: '2026-11-20',
        warranty_expiry: '2027-12-31',
      },
      {
        instrument_code: 'INST-PCR-01',
        name: 'Cepheid GeneXpert XVI Molecular System',
        make: 'Cepheid Inc',
        model: 'GeneXpert XVI',
        serial_number: 'CPH-GX16-1184',
        department: 'microbiology',
        bench_location: 'Molecular / Micro Bench',
        connectivity_type: 'file_export',
        protocol: 'vendor_file',
        status: 'active',
        capacity_tests_per_hour: 16,
        ip_address: '192.168.10.52',
        port: 5002,
        vendor_contact: 'Cepheid Global Support',
        next_service_date: '2027-01-10',
        warranty_expiry: '2028-03-31',
      },
      {
        instrument_code: 'INST-POC-01',
        name: 'Accu-Chek Inform II Bedside Glucometer',
        make: 'Roche Diagnostics',
        model: 'Accu-Chek Inform II',
        serial_number: 'RCH-POC-7712',
        department: 'poc',
        bench_location: 'Emergency POC Station',
        connectivity_type: 'poc_docking',
        protocol: 'hl7',
        status: 'active',
        capacity_tests_per_hour: 30,
        vendor_contact: 'Roche POC Desk',
      },
      {
        instrument_code: 'INST-MAN-01',
        name: 'Manual Microscopy & Urinalysis Bench',
        make: 'Olympus',
        model: 'CX23 Clinical Microscope',
        serial_number: 'OLY-CX23-3391',
        department: 'manual_bench',
        bench_location: 'Microscopy Bench M1',
        connectivity_type: 'manual_entry',
        protocol: 'manual',
        status: 'active',
        capacity_tests_per_hour: 20,
      },
    ])
    .returning(['id', 'instrument_code']);

  const hemInst = instruments.find((i) => i.instrument_code === 'INST-HEM-01');
  const bioInst = instruments.find((i) => i.instrument_code === 'INST-BIO-01');
  const pcrInst = instruments.find((i) => i.instrument_code === 'INST-PCR-01');
  const manInst = instruments.find((i) => i.instrument_code === 'INST-MAN-01');

  // Test-to-Instrument Mappings with method-specific reference ranges & critical limits
  if (hemInst && bioInst && pcrInst && manInst) {
    await knex('lab_test_instrument_mappings').del();
    await knex('lab_test_instrument_mappings').insert([
      {
        test_type: 'HGB',
        instrument_id: hemInst.id,
        method_name: 'SLS-Hemoglobin Spectrophotometry',
        instrument_test_code: 'HGB',
        units: 'g/dL',
        decimal_precision: 1,
        ref_range_low: 12.0,
        ref_range_high: 17.5,
        critical_low: 7.0,
        critical_high: 20.0,
        is_primary: true,
      },
      {
        test_type: 'CBC',
        instrument_id: hemInst.id,
        method_name: 'Impedance & Semiconductor Flow Cytometry',
        instrument_test_code: 'CBC-DIFF',
        units: '10^3/uL',
        decimal_precision: 2,
        ref_range_low: 4.5,
        ref_range_high: 11.0,
        critical_low: 2.0,
        critical_high: 30.0,
        is_primary: true,
      },
      {
        test_type: 'RBS',
        instrument_id: bioInst.id,
        method_name: 'Hexokinase Enzymatic UV',
        instrument_test_code: 'GLU-R',
        units: 'mg/dL',
        decimal_precision: 1,
        ref_range_low: 70.0,
        ref_range_high: 140.0,
        critical_low: 45.0,
        critical_high: 400.0,
        is_primary: true,
      },
      {
        test_type: 'FBS',
        instrument_id: bioInst.id,
        method_name: 'Hexokinase Enzymatic UV',
        instrument_test_code: 'GLU-F',
        units: 'mg/dL',
        decimal_precision: 1,
        ref_range_low: 70.0,
        ref_range_high: 100.0,
        critical_low: 50.0,
        critical_high: 350.0,
        is_primary: true,
      },
      {
        test_type: 'CREATININE',
        instrument_id: bioInst.id,
        method_name: 'Kinetic Colorimetric (Jaffe Rate-Blanked)',
        instrument_test_code: 'CREAT-J',
        units: 'mg/dL',
        decimal_precision: 2,
        ref_range_low: 0.6,
        ref_range_high: 1.2,
        critical_low: 0.3,
        critical_high: 5.0,
        is_primary: true,
      },
      {
        test_type: 'ALT',
        instrument_id: bioInst.id,
        method_name: 'IFCC UV with Pyridoxal Phosphate',
        instrument_test_code: 'ALT-UV',
        units: 'U/L',
        decimal_precision: 1,
        ref_range_low: 0.0,
        ref_range_high: 40.0,
        critical_low: 0.0,
        critical_high: 250.0,
        is_primary: true,
      },
      {
        test_type: 'AST',
        instrument_id: bioInst.id,
        method_name: 'IFCC UV with Pyridoxal Phosphate',
        instrument_test_code: 'AST-UV',
        units: 'U/L',
        decimal_precision: 1,
        ref_range_low: 0.0,
        ref_range_high: 40.0,
        critical_low: 0.0,
        critical_high: 250.0,
        is_primary: true,
      },
      {
        test_type: 'SPUTUM-AFB',
        instrument_id: pcrInst.id,
        method_name: 'Automated Real-Time Nested PCR',
        instrument_test_code: 'XPERT-MTB',
        units: 'Qualitative',
        decimal_precision: 0,
        ref_range_text: 'MTB Not Detected',
        is_primary: true,
      },
      {
        test_type: 'URINALYSIS',
        instrument_id: manInst.id,
        method_name: 'Visual Strip Reflectance & Brightfield Microscopy',
        instrument_test_code: 'URI-VIS',
        units: 'Semi-Quantitative',
        decimal_precision: 0,
        ref_range_text: 'Negative / Normal',
        is_primary: true,
      },
    ]);

    // QC Materials Master
    await knex('qc_materials').del();
    const qcMaterials = await knex('qc_materials')
      .insert([
        {
          lot_number: 'E-CHECK-2026-N',
          control_name: 'Sysmex e-Check Level 2 (Normal)',
          instrument_id: hemInst.id,
          test_type: 'HGB',
          level: 'level_2_normal',
          target_mean: 14.2,
          target_sd: 0.35,
          expiry_date: '2027-01-31',
          is_active: true,
        },
        {
          lot_number: 'PRECICONTROL-CC1',
          control_name: 'Roche PreciControl ClinChem Multi 1 (Normal)',
          instrument_id: bioInst.id,
          test_type: 'CREATININE',
          level: 'level_2_normal',
          target_mean: 1.05,
          target_sd: 0.04,
          expiry_date: '2027-03-31',
          is_active: true,
        },
        {
          lot_number: 'PRECICONTROL-CC1',
          control_name: 'Roche PreciControl ClinChem Multi 1 (Normal)',
          instrument_id: bioInst.id,
          test_type: 'RBS',
          level: 'level_2_normal',
          target_mean: 98.0,
          target_sd: 2.8,
          expiry_date: '2027-03-31',
          is_active: true,
        },
      ])
      .returning(['id', 'test_type']);

    // On-board Reagents
    await knex('instrument_reagent_lots').del();
    await knex('instrument_reagent_lots').insert([
      {
        instrument_id: hemInst.id,
        reagent_name: 'Sysmex Cellpack DCL Diluent',
        lot_number: 'DCL-9921',
        expiry_date: '2027-08-31',
        initial_tests: 500,
        tests_remaining: 420,
        status: 'active',
      },
      {
        instrument_id: hemInst.id,
        reagent_name: 'Sysmex Fluorocell WDF Lysing Reagent',
        lot_number: 'WDF-4412',
        expiry_date: '2027-05-15',
        initial_tests: 300,
        tests_remaining: 260,
        status: 'active',
      },
      {
        instrument_id: bioInst.id,
        reagent_name: 'Roche Cobas Glucose HK Reagent Cassette',
        lot_number: 'GLU-8821',
        expiry_date: '2027-06-30',
        initial_tests: 400,
        tests_remaining: 350,
        status: 'active',
      },
      {
        instrument_id: bioInst.id,
        reagent_name: 'Roche Cobas Creatinine Jaffe Gen 2',
        lot_number: 'CRE-5520',
        expiry_date: '2027-04-30',
        initial_tests: 350,
        tests_remaining: 290,
        status: 'active',
      },
    ]);
  }
}

