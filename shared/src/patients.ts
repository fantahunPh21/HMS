/**
 * Comprehensive Patient Registration, Ethiopian Calendar Utilities,
 * 3-Part Naming, Structured Allergies, MRN Check Digits, and Duplicate Detection.
 */

export const ALLERGY_STATUSES = [
  'no_known_allergies', // Confirmed none
  'unknown', // Not yet asked / recorded
  'listed', // Documented allergens
] as const;
export type AllergyStatus = (typeof ALLERGY_STATUSES)[number];

export const ALLERGY_SEVERITIES = [
  'mild',
  'moderate',
  'severe_anaphylaxis',
] as const;
export type AllergySeverity = (typeof ALLERGY_SEVERITIES)[number];

export interface StructuredAllergy {
  id: string;
  substance: string; // e.g. "Penicillin", "Sulfa", "Peanuts"
  reaction?: string; // e.g. "Urticaria / Rash", "Anaphylaxis", "Bronchospasm"
  severity: AllergySeverity;
  verification_status: 'patient_reported' | 'clinically_verified';
  recorded_by: string;
  recorded_by_name?: string;
  verified_by?: string | null;
  verified_by_name?: string | null;
  recorded_at: string;
  verified_at?: string | null;
}

export const PATIENT_STATUSES = [
  'active',
  'deceased',
  'merged',
  'inactive',
] as const;
export type PatientStatus = (typeof PATIENT_STATUSES)[number];

export const NATIONAL_ID_TYPES = [
  'national_id_fayda',
  'kebele_id',
  'passport',
  'driver_license',
  'refugee_id',
  'other',
] as const;
export type NationalIdType = (typeof NATIONAL_ID_TYPES)[number];

export const PHONE_OWNER_TYPES = [
  'self',
  'guardian_parent',
  'spouse',
  'neighbor_relative',
  'other',
] as const;
export type PhoneOwnerType = (typeof PHONE_OWNER_TYPES)[number];

/**
 * 3-Part Ethiopian Naming convention: Given Name + Father's Name + Grandfather's Name
 */
export function formatEthiopianFullName(
  firstName: string,
  fatherName?: string | null,
  grandfatherName?: string | null,
): string {
  const parts = [firstName.trim()];
  if (fatherName && fatherName.trim()) parts.push(fatherName.trim());
  if (grandfatherName && grandfatherName.trim()) parts.push(grandfatherName.trim());
  return parts.join(' ');
}

/**
 * Phone Number Normalization to Ethiopian standard +251...
 */
export function normalizeEthiopianPhone(phone: string): string {
  let cleaned = phone.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '+251' + cleaned.slice(1);
  } else if (cleaned.startsWith('251')) {
    cleaned = '+' + cleaned;
  } else if (cleaned.startsWith('9') || cleaned.startsWith('7')) {
    cleaned = '+251' + cleaned;
  }
  return cleaned;
}

/**
 * Mask Phone Number for Privacy (e.g. +251 91 •••• 234)
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return '—';
  const clean = phone.trim();
  if (clean.length < 6) return clean;
  const start = clean.slice(0, 6);
  const end = clean.slice(-3);
  return `${start} •••• ${end}`;
}

/**
 * Calculates Luhn check digit for an integer sequence or document code
 */
export function calculateMrnCheckDigit(numericStr: string): number {
  const digits = numericStr.replace(/\D/g, '').split('').map(Number);
  let sum = 0;
  let alternate = true;

  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits[i]!;
    if (alternate) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alternate = !alternate;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Formats MRN with Check Digit: e.g. HMS-MRN-2026-00042-7
 */
export function formatMrnWithCheckDigit(baseMrn: string): string {
  const check = calculateMrnCheckDigit(baseMrn);
  return `${baseMrn}-${check}`;
}

/**
 * Verifies if an MRN has a valid check digit
 */
export function verifyMrnCheckDigit(fullMrn: string): boolean {
  const lastDash = fullMrn.lastIndexOf('-');
  if (lastDash === -1) return true; // Legacy without check digit

  const base = fullMrn.slice(0, lastDash);
  const check = Number(fullMrn.slice(lastDash + 1));
  if (isNaN(check)) return true; // Non-check digit format

  return calculateMrnCheckDigit(base) === check;
}

/**
 * Calculates display age with infant granularity (days/months for under 2 years)
 */
export function calculateDetailedAge(dobIso: string): {
  years: number;
  months: number;
  days: number;
  displayAge: string;
} {
  const dob = new Date(dobIso);
  const now = new Date();

  if (isNaN(dob.getTime()) || dob > now) {
    return { years: 0, months: 0, days: 0, displayAge: '0 days' };
  }

  let years = now.getFullYear() - dob.getFullYear();
  let months = now.getMonth() - dob.getMonth();
  let days = now.getDate() - dob.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    days += prevMonthDays;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  let displayAge = '';
  if (years === 0 && months === 0) {
    displayAge = `${days} day${days === 1 ? '' : 's'}`;
  } else if (years === 0) {
    displayAge = `${months} month${months === 1 ? '' : 's'} ${days}d`;
  } else if (years < 2) {
    displayAge = `${years}y ${months}m`;
  } else {
    displayAge = `${years} years`;
  }

  return { years, months, days, displayAge };
}

/**
 * Simple Ethiopian Calendar (EC) Approximation Converter
 * (Ethiopian Year is approximately Gregorian Year - 7 or - 8, with Meskerem starting Sep 11)
 */
export function gregorianToEthiopianApprox(date: Date): { ecYear: number; ecMonth: number; ecDay: number; displayEc: string } {
  const gYear = date.getFullYear();
  const gMonth = date.getMonth() + 1; // 1-12
  const gDay = date.getDate();

  // New year on Sep 11 (or Sep 12 on leap years)
  const isAfterMeskerem = (gMonth > 9) || (gMonth === 9 && gDay >= 11);
  const ecYear = isAfterMeskerem ? gYear - 7 : gYear - 8;

  // Approximate month names
  const ETH_MONTHS = [
    'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yakatit',
    'Magabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'
  ];

  return {
    ecYear,
    ecMonth: 1,
    ecDay: gDay,
    displayEc: `${gDay} Meskerem ${ecYear} E.C. (Approx)`,
  };
}
