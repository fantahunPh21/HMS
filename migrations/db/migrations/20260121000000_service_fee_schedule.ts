import type { Knex } from 'knex';

const DEFAULT_LAB_FEES = [
  { service_code: 'CBC', service_name: 'Complete Blood Count (CBC)', unit_price: 150 },
  { service_code: 'MALARIA-RDT', service_name: 'Malaria Rapid Diagnostic Test', unit_price: 80 },
  { service_code: 'MALARIA-BF', service_name: 'Malaria Blood Film', unit_price: 80 },
  { service_code: 'RBS', service_name: 'Random Blood Sugar (RBS)', unit_price: 70 },
  { service_code: 'FBS', service_name: 'Fasting Blood Sugar (FBS)', unit_price: 70 },
  { service_code: 'URINALYSIS', service_name: 'Urinalysis', unit_price: 60 },
  { service_code: 'WIDAL', service_name: 'Widal Test (Typhoid)', unit_price: 100 },
  { service_code: 'HIV-RAPID', service_name: 'HIV Rapid Test', unit_price: 50 },
  { service_code: 'HBsAg', service_name: 'Hepatitis B Surface Antigen', unit_price: 120 },
  { service_code: 'STOOL-OP', service_name: 'Stool Exam (Ova & Parasites)', unit_price: 60 },
  { service_code: 'UPT', service_name: 'Urine Pregnancy Test', unit_price: 70 },
  { service_code: 'HGB', service_name: 'Hemoglobin', unit_price: 60 },
  { service_code: 'ESR', service_name: 'Erythrocyte Sedimentation Rate', unit_price: 70 },
  { service_code: 'CREATININE', service_name: 'Serum Creatinine', unit_price: 120 },
  { service_code: 'ALT', service_name: 'Alanine Aminotransferase (ALT)', unit_price: 120 },
  { service_code: 'AST', service_name: 'Aspartate Aminotransferase (AST)', unit_price: 120 },
  { service_code: 'SPUTUM-AFB', service_name: 'Sputum AFB (TB)', unit_price: 80 },
  { service_code: 'BLOOD-GROUP', service_name: 'Blood Group & Rh', unit_price: 80 },
  { service_code: 'ELECTROLYTES', service_name: 'Electrolytes (Na/K)', unit_price: 200 },
];

const DEFAULT_OTHER_FEES = [
  { service_code: 'PROC-DRESS', service_name: 'Wound Dressing', category: 'procedure', unit_price: 80 },
  { service_code: 'PROC-INJ', service_name: 'Injection Administration', category: 'procedure', unit_price: 40 },
  { service_code: 'PROC-IV', service_name: 'IV Cannulation & Fluid Setup', category: 'procedure', unit_price: 120 },
  { service_code: 'CERT-MED', service_name: 'Medical Certificate', category: 'other', unit_price: 150 },
  { service_code: 'BED-DAILY', service_name: 'Inpatient Daily Bed Charge (General)', category: 'bed', unit_price: 250 },
];

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('hospital_settings', (table) => {
    table.decimal('registration_fee', 12, 2).notNullable().defaultTo(50);
    table.decimal('default_lab_fee', 12, 2).notNullable().defaultTo(100);
  });

  await knex.schema.createTable('service_fees', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.text('service_code').notNullable().unique();
    table.text('service_name').notNullable();
    table.text('category').notNullable().defaultTo('other'); // registration | consultation | lab | procedure | bed | other
    table.decimal('unit_price', 12, 2).notNullable().defaultTo(0);
    table.boolean('active').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex('service_fees').insert([
    ...DEFAULT_LAB_FEES.map((f) => ({ ...f, category: 'lab', active: true })),
    ...DEFAULT_OTHER_FEES.map((f) => ({ ...f, active: true })),
  ]);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('service_fees');
  await knex.schema.alterTable('hospital_settings', (table) => {
    table.dropColumn('default_lab_fee');
    table.dropColumn('registration_fee');
  });
}
