import { describe, expect, it } from 'vitest';
import { computeInvoiceTotal } from './billingCalculation.js';

describe('computeInvoiceTotal', () => {
  it('sums qty * unit_price across multiple lines', () => {
    const total = computeInvoiceTotal([
      { description: 'Consultation', qty: 1, unit_price: 100 },
      { description: 'Amoxicillin 500mg', qty: 10, unit_price: 2.5 },
    ]);
    expect(total).toBe(125);
  });

  it('treats an empty line-item list as zero', () => {
    expect(computeInvoiceTotal([])).toBe(0);
  });

  it('ignores zero-quantity and zero-price lines without affecting the total', () => {
    const total = computeInvoiceTotal([
      { description: 'Free sample', qty: 5, unit_price: 0 },
      { description: 'Waived item', qty: 0, unit_price: 50 },
      { description: 'Consultation', qty: 1, unit_price: 100 },
    ]);
    expect(total).toBe(100);
  });

  it('rounds to 2 decimal places', () => {
    const total = computeInvoiceTotal([{ description: 'Item', qty: 3, unit_price: 0.1 }]);
    expect(total).toBe(0.3);
  });
});
