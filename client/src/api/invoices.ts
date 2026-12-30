import type {
  Charge,
  CashierShift,
  Payment,
  PaymentMethod,
  RefundRecord,
  CreditNote,
  FinancialClearanceReport,
  InvoiceStatus,
} from '@hms/shared';
import { apiRequest } from '../lib/api';

export interface InvoiceLineItem {
  charge_id?: string;
  description: string;
  qty: number;
  unit_price: number;
  total_price?: number;
  patient_portion?: number;
  payer_portion?: number;
  tax_amount?: number;
}

export interface Invoice {
  id: string;
  invoice_id: string;
  patient_id: string;
  mrn: string;
  full_name: string;
  encounter_type?: string;
  encounter_id?: string | null;
  line_items: InvoiceLineItem[];
  subtotal?: number;
  discount_amount?: number;
  tax_amount?: number;
  amount: number;
  paid_amount?: number;
  balance_due?: number;
  payer_category: string | null;
  status: InvoiceStatus | string;
  shift_id?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceDraft {
  patient_id: string;
  payer_category: string | null;
  line_items: InvoiceLineItem[];
  pending_charges?: Charge[];
}

export interface CreateInvoiceInput {
  patient_id: string;
  encounter_type?: string;
  encounter_id?: string;
  line_items: InvoiceLineItem[];
  payer_category?: string;
  discount_amount?: number;
  tax_amount?: number;
  shift_id?: string;
}

export interface RecordPaymentInput {
  patient_id: string;
  shift_id?: string;
  invoice_ids: string[];
  total_amount: number;
  tendered_amount: number;
  change_amount?: number;
  method: PaymentMethod;
  reference_number?: string;
  idempotency_key?: string;
  notes?: string;
  waiver_reason?: string;
  supervisor_staff_id?: string;
  supervisor_pin?: string;
}

export async function getDraft(token: string, patientId: string): Promise<InvoiceDraft> {
  return apiRequest<InvoiceDraft>(`/api/invoices/draft/${encodeURIComponent(patientId)}`, { token });
}

export async function listPendingCharges(token: string, patientId: string): Promise<Charge[]> {
  return apiRequest<Charge[]>(`/api/invoices/charges/${encodeURIComponent(patientId)}`, { token });
}

export async function listInvoices(token: string, status?: string): Promise<Invoice[]> {
  const params = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<Invoice[]>(`/api/invoices${params}`, { token });
}

export async function createInvoice(token: string, input: CreateInvoiceInput): Promise<Invoice> {
  return apiRequest<Invoice>('/api/invoices', { method: 'POST', body: input, token });
}

export async function recordPayment(token: string, input: RecordPaymentInput): Promise<Payment> {
  return apiRequest<Payment>('/api/invoices/pay', { method: 'POST', body: input, token });
}

export async function payInvoice(token: string, id: string): Promise<Invoice> {
  return apiRequest<Invoice>(`/api/invoices/${encodeURIComponent(id)}/pay`, { method: 'POST', token });
}

export async function voidInvoice(token: string, id: string, reason: string): Promise<Invoice> {
  return apiRequest<Invoice>(`/api/invoices/${encodeURIComponent(id)}/void`, {
    method: 'POST',
    body: { reason },
    token,
  });
}

export async function updateInvoiceAmount(
  token: string,
  id: string,
  amount: number,
  reason?: string,
): Promise<Invoice> {
  return apiRequest<Invoice>(`/api/invoices/${encodeURIComponent(id)}/amount`, {
    method: 'PATCH',
    body: { amount, reason },
    token,
  });
}

// Cashier Shifts
export async function getCurrentShift(token: string): Promise<CashierShift | null> {
  return apiRequest<CashierShift | null>('/api/invoices/shifts/current', { token });
}

export async function listShifts(token: string): Promise<CashierShift[]> {
  return apiRequest<CashierShift[]>('/api/invoices/shifts', { token });
}

export async function openShift(token: string, opening_float: number): Promise<CashierShift> {
  return apiRequest<CashierShift>('/api/invoices/shifts/open', {
    method: 'POST',
    body: { opening_float },
    token,
  });
}

export async function closeShift(
  token: string,
  shiftId: string,
  actual_cash_counted: number,
  supervisor_id?: string,
  supervisor_name?: string,
  supervisor_notes?: string,
): Promise<CashierShift> {
  return apiRequest<CashierShift>(`/api/invoices/shifts/${encodeURIComponent(shiftId)}/close`, {
    method: 'POST',
    body: { actual_cash_counted, supervisor_id, supervisor_name, supervisor_notes },
    token,
  });
}

// Refunds & Credit Notes
export async function requestRefund(
  token: string,
  input: { payment_id: string; invoice_id: string; amount: number; reason: string },
): Promise<RefundRecord> {
  return apiRequest<RefundRecord>('/api/invoices/refunds', { method: 'POST', body: input, token });
}

export async function createCreditNote(
  token: string,
  input: { invoice_id: string; patient_id: string; amount: number; reason: string },
): Promise<CreditNote> {
  return apiRequest<CreditNote>('/api/invoices/credit-notes', { method: 'POST', body: input, token });
}

// Financial Clearance
export async function getFinancialClearance(
  token: string,
  patientId: string,
  admissionId?: string,
): Promise<FinancialClearanceReport> {
  const params = admissionId ? `?admission_id=${encodeURIComponent(admissionId)}` : '';
  return apiRequest<FinancialClearanceReport>(`/api/invoices/clearance/${encodeURIComponent(patientId)}${params}`, { token });
}

export async function overrideFinancialClearance(
  token: string,
  patientId: string,
  reason: string,
  admissionId?: string,
): Promise<unknown> {
  return apiRequest(`/api/invoices/clearance/${encodeURIComponent(patientId)}/override`, {
    method: 'POST',
    body: { reason, admission_id: admissionId },
    token,
  });
}
