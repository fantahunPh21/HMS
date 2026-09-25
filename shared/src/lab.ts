/**
 * Laboratory Equipment, Instruments, Quality Control, and Specialized Disciplines
 * Types, Constants, Enums, and Utility Engines per HMS Laboratory Integration Specification.
 */

export const INSTRUMENT_TYPES = [
  'hematology',
  'biochemistry',
  'immunoassay',
  'coagulation',
  'urinalysis',
  'microbiology',
  'blood_gas',
  'poc',
  'manual_bench',
] as const;
export type InstrumentType = (typeof INSTRUMENT_TYPES)[number];

export const CONNECTIVITY_TYPES = [
  'bidirectional',
  'one_way',
  'file_export',
  'manual_entry',
  'poc_docking',
] as const;
export type ConnectivityType = (typeof CONNECTIVITY_TYPES)[number];

export const PROTOCOL_TYPES = [
  'hl7',
  'astm_lis2',
  'serial',
  'tcp_ip',
  'vendor_file',
  'manual',
] as const;
export type ProtocolType = (typeof PROTOCOL_TYPES)[number];

export const INSTRUMENT_STATUSES = [
  'active',
  'maintenance',
  'out_of_service',
  'calibration_due',
] as const;
export type InstrumentStatus = (typeof INSTRUMENT_STATUSES)[number];

export const QC_LEVELS = [
  'level_1_low',
  'level_2_normal',
  'level_3_high',
] as const;
export type QcLevel = (typeof QC_LEVELS)[number];

export const WESTGARD_RULES = [
  '1_2s', // Warning: 1 point > 2 SD
  '1_3s', // Reject: 1 point > 3 SD
  '2_2s', // Reject: 2 consecutive points > 2 SD on same side
  'R_4s', // Reject: Range of 2 points > 4 SD (e.g. +2.1 and -2.1 in same run)
  '4_1s', // Reject: 4 consecutive points > 1 SD on same side
  '10_x', // Reject: 10 consecutive points on same side of mean
] as const;
export type WestgardRule = (typeof WESTGARD_RULES)[number];

export const SPECIMEN_CHAIN_EVENTS = [
  'collected',
  'received_in_lab',
  'aliquoted',
  'loaded_on_analyzer',
  'resulted',
  'stored_in_rack',
  'discarded',
] as const;
export type SpecimenChainEvent = (typeof SPECIMEN_CHAIN_EVENTS)[number];

export const AST_SUSCEPTIBILITY = [
  'S', // Sensitive
  'I', // Intermediate
  'R', // Resistant
] as const;
export type AstSusceptibility = (typeof AST_SUSCEPTIBILITY)[number];

export const CULTURE_STAGES = [
  'specimen_planted',
  'growth_observed',
  'organism_isolated',
  'ast_completed',
  'final_reported',
] as const;
export type CultureStage = (typeof CULTURE_STAGES)[number];

export interface InstrumentRecord {
  id: string;
  instrument_code: string;
  name: string;
  make: string;
  model: string;
  serial_number: string;
  department: InstrumentType;
  bench_location: string;
  connectivity_type: ConnectivityType;
  protocol: ProtocolType;
  status: InstrumentStatus;
  capacity_tests_per_hour: number;
  ip_address?: string | null;
  port?: number | null;
  vendor_contact?: string | null;
  next_service_date?: string | null;
  warranty_expiry?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TestInstrumentMapping {
  id: string;
  test_type: string;
  instrument_id: string;
  method_name: string;
  instrument_test_code: string;
  units: string;
  decimal_precision: number;
  ref_range_low?: number | null;
  ref_range_high?: number | null;
  ref_range_text?: string | null;
  critical_low?: number | null;
  critical_high?: number | null;
  is_primary: boolean;
}

export interface QcMaterial {
  id: string;
  lot_number: string;
  control_name: string;
  instrument_id: string;
  test_type: string;
  level: QcLevel;
  target_mean: number;
  target_sd: number;
  expiry_date: string;
  is_active: boolean;
}

export interface QcRun {
  id: string;
  qc_material_id: string;
  instrument_id: string;
  test_type: string;
  run_timestamp: string;
  observed_value: number;
  z_score: number;
  status: 'passed' | 'warning' | 'rejected';
  violated_rule?: WestgardRule | null;
  corrective_action?: string | null;
  technician_id: string;
  verified_by?: string | null;
}

export interface SpecimenTrackingRecord {
  id: string;
  specimen_id: string;
  order_id: string;
  parent_specimen_id?: string | null;
  sample_type: string;
  storage_location?: string | null;
  rack_id?: string | null;
  rack_position?: string | null;
  hemolysis_index?: string | null; // e.g. "0", "1+", "2+"
  lipemia_index?: string | null;
  icterus_index?: string | null;
  current_status: SpecimenChainEvent;
  collected_at?: string | null;
  received_at?: string | null;
  expires_at?: string | null;
}

export interface SpecimenEventLog {
  id: string;
  specimen_id: string;
  event: SpecimenChainEvent;
  location?: string | null;
  operator_id: string;
  notes?: string | null;
  created_at: string;
}

export interface InstrumentReagentLot {
  id: string;
  instrument_id: string;
  reagent_name: string;
  lot_number: string;
  expiry_date: string;
  tests_remaining: number;
  initial_tests: number;
  status: 'active' | 'low' | 'expired' | 'depleted';
}

export interface InstrumentMaintenanceLog {
  id: string;
  instrument_id: string;
  task_type: 'daily' | 'weekly' | 'monthly' | 'calibration' | 'breakdown';
  task_name: string;
  status: 'passed' | 'failed' | 'in_progress';
  performed_by: string;
  notes?: string | null;
  created_at: string;
}

export interface MicrobiologyCulture {
  id: string;
  order_id: string;
  specimen_id: string;
  stage: CultureStage;
  organism_identified?: string | null;
  colony_count?: string | null;
  preliminary_report?: string | null;
  final_report?: string | null;
  technician_id: string;
  sensitivities: Array<{
    antibiotic: string;
    mic_value?: string;
    susceptibility: AstSusceptibility;
  }>;
  created_at: string;
  updated_at: string;
}

export interface InterfaceMessageLog {
  id: string;
  instrument_id: string;
  direction: 'inbound' | 'outbound';
  protocol: ProtocolType;
  raw_payload: string;
  parsed_status: 'success' | 'parsed_with_warnings' | 'failed';
  specimen_barcode?: string | null;
  error_details?: string | null;
  created_at: string;
}

export interface TATTarget {
  priority: 'routine' | 'urgent' | 'stat';
  target_minutes: number;
  warning_minutes: number;
}

export const LAB_TAT_TARGETS: Record<'routine' | 'urgent' | 'stat', TATTarget> = {
  stat: { priority: 'stat', target_minutes: 30, warning_minutes: 20 },
  urgent: { priority: 'urgent', target_minutes: 60, warning_minutes: 45 },
  routine: { priority: 'routine', target_minutes: 180, warning_minutes: 140 },
};

/**
 * Westgard Multirule Engine
 * Evaluates the newest QC point against target mean, target SD, and historical runs.
 */
export function evaluateWestgardRules(
  currentValue: number,
  targetMean: number,
  targetSd: number,
  historicalValues: number[] = [],
): { status: 'passed' | 'warning' | 'rejected'; violatedRule?: WestgardRule; zScore: number } {
  if (targetSd <= 0) {
    return { status: 'passed', zScore: 0 };
  }

  const zScore = Number(((currentValue - targetMean) / targetSd).toFixed(2));
  const absZ = Math.abs(zScore);

  // 1-3s: Single value exceeds 3 SD -> REJECT
  if (absZ > 3.0) {
    return { status: 'rejected', violatedRule: '1_3s', zScore };
  }

  // 1-2s: Warning if exceeds 2 SD
  if (absZ > 2.0) {
    const prevVal = historicalValues[historicalValues.length - 1];
    if (prevVal !== undefined) {
      const prevZ = Number(((prevVal - targetMean) / targetSd).toFixed(2));

      // 2-2s: Two consecutive runs exceed 2 SD on same side
      if (Math.abs(prevZ) > 2.0 && Math.sign(zScore) === Math.sign(prevZ)) {
        return { status: 'rejected', violatedRule: '2_2s', zScore };
      }

      // R-4s: One run > +2 SD and one run < -2 SD (range > 4 SD)
      if (Math.abs(zScore - prevZ) >= 4.0) {
        return { status: 'rejected', violatedRule: 'R_4s', zScore };
      }
    }

    // 4-1s: Four consecutive runs exceed 1 SD on same side
    if (historicalValues.length >= 3) {
      const last3Z = historicalValues.slice(-3).map((v) => (v - targetMean) / targetSd);
      const all4Exceed1SdSameSide =
        last3Z.every((z) => Math.abs(z) > 1.0 && Math.sign(z) === Math.sign(zScore)) &&
        absZ > 1.0;
      if (all4Exceed1SdSameSide) {
        return { status: 'rejected', violatedRule: '4_1s', zScore };
      }
    }

    // If only current exceeds 2 SD but not 3 SD, treat as 1-2s warning
    return { status: 'warning', violatedRule: '1_2s', zScore };
  }

  // 10-x: 10 consecutive runs on same side of mean
  if (historicalValues.length >= 9) {
    const last9Z = historicalValues.slice(-9).map((v) => (v - targetMean) / targetSd);
    const all10SameSide =
      last9Z.every((z) => Math.sign(z) === Math.sign(zScore) && z !== 0) && zScore !== 0;
    if (all10SameSide) {
      return { status: 'rejected', violatedRule: '10_x', zScore };
    }
  }

  return { status: 'passed', zScore };
}

/**
 * Calculated Laboratory Formulas:
 * 1. eGFR (CKD-EPI 2021)
 * 2. Anion Gap = Na - (Cl + HCO3)
 * 3. A/G Ratio = Albumin / (Total Protein - Albumin)
 * 4. LDL (Friedewald) = Total Chol - HDL - (Triglycerides / 5)
 */
export function calculateEgfr(creatinineMgDl: number, ageYears: number, isFemale: boolean): number {
  if (creatinineMgDl <= 0 || ageYears <= 0) return 0;
  const k = isFemale ? 0.7 : 0.9;
  const alpha = isFemale ? -0.241 : -0.302;
  const genderFactor = isFemale ? 1.012 : 1.0;

  const scrOverK = creatinineMgDl / k;
  const minScr = Math.min(scrOverK, 1);
  const maxScr = Math.max(scrOverK, 1);

  const egfr =
    142 *
    Math.pow(minScr, alpha) *
    Math.pow(maxScr, -1.2) *
    Math.pow(0.9938, ageYears) *
    genderFactor;

  return Math.round(egfr);
}

export function calculateAnionGap(na: number, cl: number, hco3: number): number {
  return Number((na - (cl + hco3)).toFixed(1));
}

export function calculateAgRatio(totalProteinGdl: number, albuminGdl: number): number {
  const globulin = totalProteinGdl - albuminGdl;
  if (globulin <= 0) return 0;
  return Number((albuminGdl / globulin).toFixed(2));
}

export function calculateLdl(totalChol: number, hdl: number, triglycerides: number): number {
  return Number((totalChol - hdl - triglycerides / 5).toFixed(1));
}

/**
 * Delta check evaluation: compare new result against historical result
 */
export function checkDeltaVariance(
  currentVal: number,
  previousVal: number,
  maxAllowedPercentChange = 35,
): { isDeltaExceeded: boolean; percentChange: number } {
  if (previousVal === 0) return { isDeltaExceeded: false, percentChange: 0 };
  const percentChange = Number((((currentVal - previousVal) / previousVal) * 100).toFixed(1));
  const isDeltaExceeded = Math.abs(percentChange) > maxAllowedPercentChange;
  return { isDeltaExceeded, percentChange };
}
