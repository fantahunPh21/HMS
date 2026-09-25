/**
 * Curated subset of common primary-care ICD-10 codes for the OPD
 * consultation diagnosis picker (guide Phase 1 step 4). `diagnosis_code`
 * stays free text on the server — this list drives a searchable picker,
 * not a constraint; anything not listed here can still be typed in.
 *
 * A full ICD-10 import (~14,000+ codes) is a later data-loading task, same
 * framing as the placeholder drug list from Step 1's seed data.
 */
export interface Icd10Code {
  code: string;
  description: string;
}

export const ICD10_CODES: Icd10Code[] = [
  { code: 'A00', description: 'Cholera' },
  { code: 'A01.00', description: 'Typhoid fever, unspecified' },
  { code: 'A09', description: 'Infectious gastroenteritis and colitis, unspecified' },
  { code: 'A15.9', description: 'Respiratory tuberculosis, unspecified' },
  { code: 'B01.9', description: 'Varicella without complication' },
  { code: 'B05.9', description: 'Measles without complication' },
  { code: 'B50.9', description: 'Plasmodium falciparum malaria, unspecified' },
  { code: 'B54', description: 'Unspecified malaria' },
  { code: 'B82.9', description: 'Intestinal parasitism, unspecified' },
  { code: 'D50.9', description: 'Iron deficiency anemia, unspecified' },
  { code: 'D64.9', description: 'Anemia, unspecified' },
  { code: 'E10.9', description: 'Type 1 diabetes mellitus without complications' },
  { code: 'E11.9', description: 'Type 2 diabetes mellitus without complications' },
  { code: 'E44.0', description: 'Moderate protein-energy malnutrition' },
  { code: 'E86.0', description: 'Dehydration' },
  { code: 'G40.909', description: 'Epilepsy, unspecified, not intractable' },
  { code: 'H10.9', description: 'Unspecified conjunctivitis' },
  { code: 'H66.90', description: 'Otitis media, unspecified' },
  { code: 'I10', description: 'Essential (primary) hypertension' },
  { code: 'I50.9', description: 'Heart failure, unspecified' },
  { code: 'J02.9', description: 'Acute pharyngitis, unspecified' },
  { code: 'J03.90', description: 'Acute tonsillitis, unspecified' },
  { code: 'J06.9', description: 'Acute upper respiratory infection, unspecified' },
  { code: 'J18.9', description: 'Pneumonia, unspecified organism' },
  { code: 'J45.909', description: 'Unspecified asthma, uncomplicated' },
  { code: 'K29.70', description: 'Gastritis, unspecified, without bleeding' },
  { code: 'K59.00', description: 'Constipation, unspecified' },
  { code: 'L03.90', description: 'Cellulitis, unspecified' },
  { code: 'N39.0', description: 'Urinary tract infection, site not specified' },
  { code: 'O80', description: 'Encounter for full-term uncomplicated delivery' },
  { code: 'P59.9', description: 'Neonatal jaundice, unspecified' },
  { code: 'R50.9', description: 'Fever, unspecified' },
  { code: 'R51', description: 'Headache' },
  { code: 'Z34.90', description: 'Encounter for supervision of normal pregnancy, unspecified' },
];
