export interface HospitalSettings {
  id: string;
  hospital_name: string;
  hospital_subtitle: string;
  facility_code: string;
  logo_url: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  region: string | null;
  woreda: string | null;
  currency_code: string;
  registration_fee: number;
  opd_consultation_fee: number;
  default_lab_fee: number;
  receipt_header_text: string | null;
  receipt_footer_text: string | null;
  offline_sync_interval_seconds: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export type UpdateHospitalSettingsInput = Partial<
  Omit<HospitalSettings, 'id' | 'version' | 'created_at' | 'updated_at'>
>;

export const DEFAULT_HOSPITAL_SETTINGS: Omit<HospitalSettings, 'id' | 'created_at' | 'updated_at'> = {
  hospital_name: 'Primary Hospital',
  hospital_subtitle: 'Ministry of Health — Ethiopia',
  facility_code: 'F-ETH-001',
  logo_url: null,
  phone: '+251 11 000 0000',
  email: 'info@hospital.gov.et',
  address: 'Central District, Addis Ababa, Ethiopia',
  region: 'Addis Ababa',
  woreda: 'Woreda 03',
  currency_code: 'ETB',
  registration_fee: 50,
  opd_consultation_fee: 100,
  default_lab_fee: 100,
  receipt_header_text: 'Official Patient Medical Receipt',
  receipt_footer_text: 'Thank you for choosing our hospital. Keep this receipt for reference.',
  offline_sync_interval_seconds: 30,
  version: 1,
};

export type ServiceFeeCategory =
  | 'registration'
  | 'consultation'
  | 'lab'
  | 'procedure'
  | 'bed'
  | 'other';

export interface ServiceFee {
  id: string;
  service_code: string;
  service_name: string;
  category: ServiceFeeCategory;
  unit_price: number;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}
