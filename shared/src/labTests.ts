/**
 * Curated subset of common primary-care lab tests for the Lab order-entry
 * and result-entry screens (guide Phase 2 step 11). `test_type` stays free
 * text on the server — this list drives suggestions and the reference
 * range shown at result entry, not a constraint; anything not listed here
 * can still be typed in.
 *
 * A full test/LOINC catalog is a later data-loading task, same framing as
 * the placeholder drug list (Step 1) and the ICD-10 subset (Step 4).
 */
export interface LabTest {
  test_type: string;
  name: string;
  reference_range: string;
}

export const LAB_TEST_CATALOG: LabTest[] = [
  { test_type: 'CBC', name: 'Complete Blood Count', reference_range: 'See differential' },
  { test_type: 'MALARIA-RDT', name: 'Malaria Rapid Diagnostic Test', reference_range: 'Negative' },
  { test_type: 'MALARIA-BF', name: 'Malaria Blood Film', reference_range: 'No parasites seen' },
  { test_type: 'RBS', name: 'Random Blood Sugar', reference_range: '70-140 mg/dL' },
  { test_type: 'FBS', name: 'Fasting Blood Sugar', reference_range: '70-100 mg/dL' },
  { test_type: 'URINALYSIS', name: 'Urinalysis', reference_range: 'Negative' },
  { test_type: 'WIDAL', name: 'Widal Test (Typhoid)', reference_range: 'Titer < 1:80' },
  { test_type: 'HIV-RAPID', name: 'HIV Rapid Test', reference_range: 'Non-reactive' },
  { test_type: 'HBsAg', name: 'Hepatitis B Surface Antigen', reference_range: 'Negative' },
  { test_type: 'STOOL-OP', name: 'Stool Exam (Ova & Parasites)', reference_range: 'Negative' },
  { test_type: 'UPT', name: 'Urine Pregnancy Test', reference_range: 'Negative' },
  { test_type: 'HGB', name: 'Hemoglobin', reference_range: '12-17 g/dL' },
  { test_type: 'ESR', name: 'Erythrocyte Sedimentation Rate', reference_range: '0-20 mm/hr' },
  { test_type: 'CREATININE', name: 'Serum Creatinine', reference_range: '0.6-1.2 mg/dL' },
  { test_type: 'ALT', name: 'Alanine Aminotransferase (ALT)', reference_range: 'Up to 40 U/L' },
  { test_type: 'AST', name: 'Aspartate Aminotransferase (AST)', reference_range: 'Up to 40 U/L' },
  { test_type: 'SPUTUM-AFB', name: 'Sputum AFB (TB)', reference_range: 'Negative' },
  { test_type: 'BLOOD-GROUP', name: 'Blood Group & Rh', reference_range: 'N/A' },
  { test_type: 'ELECTROLYTES', name: 'Electrolytes (Na/K)', reference_range: 'Na 135-145, K 3.5-5.0 mmol/L' },
];
