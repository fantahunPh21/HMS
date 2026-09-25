export type HmisIndicatorSet =
  | 'monthly_morbidity_mortality'
  | 'opd_ipd_summary'
  | 'full_hmis_indicators';

export type HmisExportStatus =
  | 'draft'
  | 'data_quality_review'
  | 'approved'
  | 'submitted'
  | 'accepted'
  | 'rejected';

export interface HmisDhis2DataValue {
  dataElement: string;
  period: string;
  orgUnit?: string;
  categoryOptionCombo?: string;
  attributeOptionCombo?: string;
  value: number | string;
  storedBy?: string;
  timestamp?: string;
}

export interface HmisDhis2DataValueSet {
  dataSet?: string;
  completeDate?: string;
  period: string;
  orgUnit?: string;
  dataValues: HmisDhis2DataValue[];
}

export interface HmisDiagnosisCount {
  code: string;
  name: string;
  count: number;
  under_5_count?: number;
  age_5_plus_count?: number;
}

export interface HmisLabTestCount {
  test_type: string;
  count: number;
}

export interface InpatientOutcomesSummary {
  total_admissions: number;
  total_discharges: number;
  currently_admitted: number;
  recovered_count: number;
  died_count: number;
  referred_count: number;
  against_medical_advice_count: number;
  absconded_count: number;
  inpatient_mortality_rate: number; // percentage
  avg_length_of_stay_days: number;
  midnight_bed_census: number;
}

export interface HmisSummaryData {
  period: string;
  ethiopian_period?: string;
  generated_at: string;
  opd: {
    total_visits: number;
    male_visits: number;
    female_visits: number;
    unknown_sex_visits: number;
    under_5: number;
    age_5_and_above: number;
    unknown_age_visits: number;
    top_diagnoses: HmisDiagnosisCount[];
  };
  ipd: InpatientOutcomesSummary;
  lab: {
    total_orders: number;
    total_resulted: number;
    total_flagged: number;
    avg_turnaround_minutes: number;
    tests_by_type: HmisLabTestCount[];
  };
  pharmacy: {
    total_prescriptions: number;
    total_items_dispensed: number;
    total_dosage_units_dispensed: number;
    stockout_items_count: number;
  };
  referrals: {
    outbound_count: number;
    inbound_count: number;
    feedback_received_count: number;
  };
  billing: {
    total_billed: number;
    net_cash_collected: number;
    cbhi_claims_billed: number;
    fee_waiver_subsidy: number;
    refunds_deducted: number;
  };
  data_quality: {
    completeness_score: number;
    is_valid: boolean;
    unmapped_diagnoses_count: number;
    unresulted_orders_count: number;
    validation_warnings: string[];
  };
}

export interface HmisExportRecord {
  id: string;
  export_id: string;
  period: string;
  ethiopian_period?: string | null;
  indicator_set: string;
  status: HmisExportStatus;
  version: number;
  checksum: string | null;
  file_path: string | null;
  submitted_by: string | null;
  submitter_name?: string | null;
  submitted_at: string | null;
  approver_id: string | null;
  approver_name?: string | null;
  approved_at: string | null;
  completeness_score?: number | null;
  is_closed: boolean;
  created_at: string;
  updated_at: string;
  data?: unknown;
}

export interface CreateHmisExportInput {
  period: string;
  indicator_set?: string;
  format: 'json' | 'csv';
  status?: HmisExportStatus;
}

export interface CreateHmisExportResult {
  export: HmisExportRecord;
  payload: string;
  contentType: string;
  filename: string;
  checksum: string;
}

/** National HMIS / DHIS2 DataElement standard codes for Ethiopian reporting. */
export const DHIS2_DATA_ELEMENTS = {
  OPD_TOTAL: 'HMIS_OPD_001_TOTAL_ATTENDANCE',
  OPD_UNDER_5: 'HMIS_OPD_002_UNDER_5',
  OPD_OVER_5: 'HMIS_OPD_003_OVER_5',
  OPD_MALE: 'HMIS_OPD_004_MALE',
  OPD_FEMALE: 'HMIS_OPD_005_FEMALE',
  IPD_TOTAL_ADMISSIONS: 'HMIS_IPD_001_TOTAL_ADMISSION',
  IPD_TOTAL_DISCHARGES: 'HMIS_IPD_002_TOTAL_DISCHARGE',
  IPD_DEATHS: 'HMIS_IPD_003_INPATIENT_DEATHS',
  IPD_RECOVERED: 'HMIS_IPD_004_RECOVERED',
  IPD_ALOS: 'HMIS_IPD_005_AVG_LENGTH_OF_STAY',
  LAB_TOTAL_TESTS: 'HMIS_LAB_001_TOTAL_EXAMS',
  LAB_FLAGGED_RESULTS: 'HMIS_LAB_002_CRITICAL_FLAGS',
  PHARM_DISPENSED: 'HMIS_RX_001_DISPENSED_PRESCRIPTIONS',
  REF_OUTBOUND: 'HMIS_REF_001_OUTBOUND_TRANSFERS',
  REF_INBOUND: 'HMIS_REF_002_INBOUND_TRANSFERS',
  FIN_CBHI_REVENUE: 'HMIS_FIN_001_CBHI_REVENUE',
  FIN_CASH_REVENUE: 'HMIS_FIN_002_CASH_REVENUE',
  FIN_FEE_WAIVERS: 'HMIS_FIN_003_FEE_WAIVER_SUBSIDY',
} as const;

export const DHIS2_CATEGORY_OPTION_COMBOS = {
  DEFAULT: 'HllvX50cXC0',
  MALE_UNDER_5: 'COC_MALE_UNDER5',
  FEMALE_UNDER_5: 'COC_FEMALE_UNDER5',
  MALE_5_PLUS: 'COC_MALE_5PLUS',
  FEMALE_5_PLUS: 'COC_FEMALE_5PLUS',
} as const;
