export type ReferralDirection = 'in' | 'out';

export const REFERRAL_STATUSES = ['open', 'completed', 'cancelled'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export interface Referral {
  id: string;
  referral_id: string;
  patient_id: string;
  patient_mrn?: string;
  patient_name?: string;
  direction: ReferralDirection;
  facility: string;
  reason: string | null;
  status: ReferralStatus;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateReferralInput {
  patient_id: string;
  direction: ReferralDirection;
  facility: string;
  reason?: string;
}

export interface UpdateReferralStatusInput {
  status: ReferralStatus;
}

export const COMMON_REFERRAL_FACILITIES = [
  'Tikur Anbessa Specialized Hospital (TASH)',
  "St. Paul's Hospital Millennium Medical College",
  'Alert Specialized Hospital',
  'Yekatit 12 Hospital Medical College',
  'Zewditu Memorial Hospital',
  'Tirunesh Beijing General Hospital',
  'Ras Desta Damtew Memorial Hospital',
  'Adama Hospital Medical College',
  'Hawassa University Comprehensive Specialized Hospital',
  'Bishoftu General Hospital',
  'Local Woreda / Health Center',
] as const;
