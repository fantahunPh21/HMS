/**
 * Comprehensive Billing, Invoicing, Payment & Cashier Contracts.
 */

export const OPD_CONSULTATION_FEE = 100;

export type ChargeStatus = 'pending' | 'billed' | 'paid' | 'reversed';

export type ChargeSourceType =
  | 'opd_consultation'
  | 'prescription_dispense'
  | 'lab_order'
  | 'bed_day'
  | 'consumable_issue'
  | 'procedure_service'
  | 'emergency_fee';

export interface Charge {
  id: string;
  patient_id: string;
  encounter_type: 'opd' | 'ipd' | 'emergency';
  encounter_id?: string | null;
  service_code: string;
  service_description: string;
  quantity: number;
  unit_price: number; // In Birr (or minor units)
  total_price: number;
  payer_category: string;
  source_type: ChargeSourceType;
  source_id: string;
  status: ChargeStatus;
  invoice_id?: string | null;
  reversed_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceListItem {
  id: string;
  service_code: string;
  service_name: string;
  category: 'consultation' | 'laboratory' | 'pharmacy' | 'bed_stay' | 'procedure' | 'consumable';
  payer_tier: 'cash' | 'cbhi' | 'corporate' | 'standard';
  unit_price: number;
  is_taxable: boolean;
  tax_rate_percent: number;
  is_active: boolean;
}

export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'void'
  | 'refunded'
  | 'written_off';

export interface InvoiceLineItem {
  charge_id?: string;
  description: string;
  qty: number;
  unit_price: number;
  total_price: number;
  patient_portion?: number;
  payer_portion?: number;
  tax_amount?: number;
}

export interface Invoice {
  id: string;
  invoice_id: string;
  patient_id: string;
  mrn?: string;
  full_name?: string;
  encounter_type?: string;
  encounter_id?: string | null;
  line_items: InvoiceLineItem[];
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  amount: number; // total after discount & tax
  paid_amount: number;
  balance_due: number;
  status: InvoiceStatus;
  payer_category: string;
  shift_id?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export type PaymentMethod =
  | 'cash'
  | 'telebirr'
  | 'cbe_birr'
  | 'card_pos'
  | 'bank_transfer'
  | 'insurance_receivable'
  | 'waiver_grant';

export interface PaymentAllocation {
  invoice_id: string;
  amount: number;
}

export interface Payment {
  id: string;
  receipt_number: string;
  patient_id: string;
  shift_id: string;
  cashier_id: string;
  cashier_name: string;
  total_amount: number;
  tendered_amount: number;
  change_amount: number;
  method: PaymentMethod;
  reference_number?: string | null;
  status: 'completed' | 'voided' | 'refunded';
  allocations: PaymentAllocation[];
  idempotency_key?: string | null;
  notes?: string | null;
  created_at: string;
}

export type ShiftStatus = 'open' | 'closed';

export interface CashierShift {
  id: string;
  shift_number: string;
  cashier_id: string;
  cashier_name: string;
  opened_at: string;
  closed_at?: string | null;
  opening_float: number;
  total_collected_cash: number;
  total_collected_digital: number;
  expected_cash_drawer: number;
  actual_cash_counted?: number | null;
  over_short_amount?: number | null;
  status: ShiftStatus;
  supervisor_id?: string | null;
  supervisor_name?: string | null;
  supervisor_notes?: string | null;
  created_at: string;
}

export interface RefundRecord {
  id: string;
  payment_id: string;
  invoice_id: string;
  amount: number;
  reason: string;
  requested_by: string;
  approved_by?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface CreditNote {
  id: string;
  credit_note_id: string;
  invoice_id: string;
  patient_id: string;
  amount: number;
  reason: string;
  issued_by: string;
  created_at: string;
}

export interface DiscountRecord {
  id: string;
  invoice_id: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  calculated_amount: number;
  reason: string;
  requested_by: string;
  approved_by?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface FinancialClearanceReport {
  patient_id: string;
  patient_name?: string;
  mrn?: string;
  admission_id?: string | null;
  can_discharge: boolean;
  unsettled_invoices_count: number;
  total_balance_due: number;
  is_overridden: boolean;
  override_reason?: string | null;
  override_by?: string | null;
  override_at?: string | null;
}
