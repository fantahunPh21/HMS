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

/**
 * Pure invoice-total calculation — no DB access, per guide Section 9's
 * explicit call-out to unit test "billing calculation". The server always
 * recomputes this from `line_items` rather than trusting a client-sent
 * total, so a tampered request can't under-charge a patient.
 */
export function computeInvoiceTotal(lineItems: InvoiceLineItem[]): number {
  const total = lineItems.reduce((sum, item) => sum + item.qty * item.unit_price, 0);
  return Math.round(total * 100) / 100;
}
