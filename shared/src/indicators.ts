/**
 * Centralized Indicator Dictionary & Quality Control
 * Single source of truth for all HMIS, MOH, and hospital executive indicators.
 */

export interface IndicatorDefinition {
  code: string;
  name: string;
  category: 'opd' | 'ipd' | 'lab' | 'pharmacy' | 'referrals' | 'finance' | 'quality';
  description: string;
  numeratorRule: string;
  denominatorRule?: string;
  unit: 'count' | 'percentage' | 'days' | 'currency' | 'minutes';
}

export const INDICATOR_DEFINITIONS: Record<string, IndicatorDefinition> = {
  // OPD Indicators
  OPD_TOTAL_VISITS: {
    code: 'OPD_TOTAL_VISITS',
    name: 'Total OPD Consultations',
    category: 'opd',
    description: 'Total completed outpatient consultation encounters in the reporting period.',
    numeratorRule: 'opd_visits where is_deleted = false and status not in (cancelled, no_show, left_without_being_seen)',
    unit: 'count',
  },
  OPD_UNDER_5: {
    code: 'OPD_UNDER_5',
    name: 'OPD Consultations (Under 5 Years)',
    category: 'opd',
    description: 'OPD visits by patients whose age on the visit date was strictly less than 5.0 years.',
    numeratorRule: 'Completed OPD visits where (visit_date - patient.date_of_birth) < 5 years',
    unit: 'count',
  },
  OPD_5_AND_ABOVE: {
    code: 'OPD_5_AND_ABOVE',
    name: 'OPD Consultations (5 Years and Above)',
    category: 'opd',
    description: 'OPD visits by patients whose age on the visit date was 5.0 years or greater.',
    numeratorRule: 'Completed OPD visits where (visit_date - patient.date_of_birth) >= 5 years or DOB missing',
    unit: 'count',
  },

  // IPD Indicators
  IPD_TOTAL_ADMISSIONS: {
    code: 'IPD_TOTAL_ADMISSIONS',
    name: 'Total Inpatient Admissions',
    category: 'ipd',
    description: 'Total new inpatient admissions initiated within the period (excludes internal ward transfers).',
    numeratorRule: 'admissions where is_deleted = false and admitted_at within period bounds',
    unit: 'count',
  },
  IPD_TOTAL_DISCHARGES: {
    code: 'IPD_TOTAL_DISCHARGES',
    name: 'Total Inpatient Discharges',
    category: 'ipd',
    description: 'Total patients discharged from inpatient wards within the period.',
    numeratorRule: 'admissions where is_deleted = false and status = discharged and discharged_at within period',
    unit: 'count',
  },
  IPD_INPATIENT_DEATHS: {
    code: 'IPD_INPATIENT_DEATHS',
    name: 'Inpatient Deaths',
    category: 'ipd',
    description: 'Total inpatient deaths occurring within the facility in the period.',
    numeratorRule: 'admissions where discharge_outcome = died and discharged_at within period',
    unit: 'count',
  },
  IPD_MORTALITY_RATE: {
    code: 'IPD_MORTALITY_RATE',
    name: 'Inpatient Hospital Mortality Rate (%)',
    category: 'ipd',
    description: 'Percentage of inpatient discharges resulting in death.',
    numeratorRule: 'IPD_INPATIENT_DEATHS * 100',
    denominatorRule: 'IPD_TOTAL_DISCHARGES',
    unit: 'percentage',
  },
  IPD_AVG_LENGTH_OF_STAY: {
    code: 'IPD_AVG_LENGTH_OF_STAY',
    name: 'Average Length of Stay (ALOS - Days)',
    category: 'ipd',
    description: 'Average duration of stay in days for discharged inpatients.',
    numeratorRule: 'Sum of (discharged_at - admitted_at in days) for discharged patients',
    denominatorRule: 'IPD_TOTAL_DISCHARGES',
    unit: 'days',
  },
  IPD_BED_OCCUPANCY_RATE: {
    code: 'IPD_BED_OCCUPANCY_RATE',
    name: 'Bed Occupancy Rate (%)',
    category: 'ipd',
    description: 'Percentage of available hospital bed capacity occupied by patients.',
    numeratorRule: 'Occupied active beds * 100',
    denominatorRule: 'Total operational beds (excluding maintenance)',
    unit: 'percentage',
  },

  // Lab Indicators
  LAB_TOTAL_ORDERS: {
    code: 'LAB_TOTAL_ORDERS',
    name: 'Total Laboratory Orders',
    category: 'lab',
    description: 'Total diagnostic laboratory requisitions submitted.',
    numeratorRule: 'lab_orders where is_deleted = false and created_at within period',
    unit: 'count',
  },
  LAB_TOTAL_RESULTED: {
    code: 'LAB_TOTAL_RESULTED',
    name: 'Laboratory Tests Resulted & Verified',
    category: 'lab',
    description: 'Total laboratory exams completed and signed off.',
    numeratorRule: 'lab_orders where status in (resulted, verified) and resulted_at within period',
    unit: 'count',
  },
  LAB_CRITICAL_FLAGGED: {
    code: 'LAB_CRITICAL_FLAGGED',
    name: 'Critical / Panic Value Results',
    category: 'lab',
    description: 'Total laboratory results triggering immediate clinician alert threshold.',
    numeratorRule: 'lab_orders where is_flagged = true or critical_ack_status is not null',
    unit: 'count',
  },

  // Pharmacy Indicators
  PHARMACY_TOTAL_DISPENSED_UNITS: {
    code: 'PHARMACY_TOTAL_DISPENSED_UNITS',
    name: 'Prescription Units Dispensed',
    category: 'pharmacy',
    description: 'Total count of individual pharmaceutical dosage units or packs dispensed.',
    numeratorRule: 'Sum of quantity_dispensed from medication dispenses in period',
    unit: 'count',
  },

  // Financial & Revenue Indicators
  FINANCE_NET_CASH_COLLECTED: {
    code: 'FINANCE_NET_CASH_COLLECTED',
    name: 'Net Cash Collected (ETB)',
    category: 'finance',
    description: 'Real monetary collections via cash, Telebirr, CBE, or POS, net of approved refunds.',
    numeratorRule: 'Sum of payments.tendered_amount - Sum of approved refunds in period',
    unit: 'currency',
  },
  FINANCE_CBHI_CLAIMS_BILLED: {
    code: 'FINANCE_CBHI_CLAIMS_BILLED',
    name: 'CBHI Insurance Receivables (ETB)',
    category: 'finance',
    description: 'Total Community-Based Health Insurance claims submitted for reimbursement.',
    numeratorRule: 'Sum of invoice amounts where payer_category = CBHI in period',
    unit: 'currency',
  },
  FINANCE_FEE_WAIVERS: {
    code: 'FINANCE_FEE_WAIVERS',
    name: 'Fee Waiver Social Subsidy (ETB)',
    category: 'finance',
    description: 'Total charity and government-mandated fee waivers absorbed by facility.',
    numeratorRule: 'Sum of invoice discounts and fee waiver allocations in period',
    unit: 'currency',
  },
};

/**
 * Ethiopian Calendar Conversion Map
 */
export const ETHIOPIAN_MONTHS = [
  { index: 1, name: 'Meskerem', amharic: 'መስከረም', approxGregorianStart: 'Sep 11' },
  { index: 2, name: 'Tikimt', amharic: 'ጥቅምት', approxGregorianStart: 'Oct 11' },
  { index: 3, name: 'Hidar', amharic: 'ኅዳር', approxGregorianStart: 'Nov 10' },
  { index: 4, name: 'Tahsas', amharic: 'ታኅሣሥ', approxGregorianStart: 'Dec 10' },
  { index: 5, name: 'Tir', amharic: 'ጥር', approxGregorianStart: 'Jan 09' },
  { index: 6, name: 'Yakatit', amharic: 'የካቲት', approxGregorianStart: 'Feb 08' },
  { index: 7, name: 'Megabit', amharic: 'መጋቢት', approxGregorianStart: 'Mar 10' },
  { index: 8, name: 'Miazia', amharic: 'ሚያዝያ', approxGregorianStart: 'Apr 09' },
  { index: 9, name: 'Ginbot', amharic: 'ግንቦት', approxGregorianStart: 'May 09' },
  { index: 10, name: 'Sene', amharic: 'ሰኔ', approxGregorianStart: 'Jun 08' },
  { index: 11, name: 'Hamle', amharic: 'ሐምሌ', approxGregorianStart: 'Jul 08' },
  { index: 12, name: 'Nehase', amharic: 'ነሐሴ', approxGregorianStart: 'Aug 07' },
  { index: 13, name: 'Pagume', amharic: 'ጳጉሜ', approxGregorianStart: 'Sep 06' },
] as const;

export type EthiopianMonthName = typeof ETHIOPIAN_MONTHS[number]['name'];

/**
 * Period Timezone Calculation Utilities (Africa/Addis_Ababa - UTC+3)
 */
export const FACILITY_TIMEZONE = 'Africa/Addis_Ababa';
export const TIMEZONE_OFFSET_HOURS = 3; // UTC+3

/**
 * Computes exact UTC ISO bounds for a local Gregorian YYYY-MM period in UTC+3
 */
export function getLocalPeriodBounds(period: string): { startUtc: string; endUtc: string; localLabel: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!match) {
    throw new Error(`Invalid period format "${period}". Expected format: YYYY-MM (e.g. 2026-01)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month "${month}" in period "${period}". Must be between 01 and 12.`);
  }

  // 1st of month at 00:00:00 local time (UTC+3) -> Subtract 3 hours for UTC
  const startUtcDate = new Date(Date.UTC(year, month - 1, 1, 0 - TIMEZONE_OFFSET_HOURS, 0, 0, 0));
  // 1st of next month at 00:00:00 local time (UTC+3)
  const endUtcDate = new Date(Date.UTC(year, month, 1, 0 - TIMEZONE_OFFSET_HOURS, 0, 0, 0));

  return {
    startUtc: startUtcDate.toISOString(),
    endUtc: endUtcDate.toISOString(),
    localLabel: `${year}-${String(month).padStart(2, '0')} (UTC+3)`,
  };
}

/**
 * Data Quality & Validation Rules
 */
export interface HmisValidationError {
  field: string;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface HmisDataQualityReport {
  isValid: boolean;
  completenessScore: number; // percentage 0-100
  validationErrors: HmisValidationError[];
  unmappedDiagnosesCount: number;
  unresultedOrdersCount: number;
  openEncountersCount: number;
}
