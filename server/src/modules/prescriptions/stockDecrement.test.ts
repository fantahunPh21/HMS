import { describe, expect, it } from 'vitest';
import { computeStockDecrements } from './stockDecrement.js';

describe('computeStockDecrements', () => {
  it('decrements correctly across multiple items with sufficient stock', () => {
    const result = computeStockDecrements(
      [
        { item_code: 'DRUG-A', qty: 10 },
        { item_code: 'DRUG-B', qty: 5 },
      ],
      new Map([
        ['DRUG-A', 100],
        ['DRUG-B', 20],
      ]),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.decrements.get('DRUG-A')).toBe(90);
      expect(result.decrements.get('DRUG-B')).toBe(15);
    }
  });

  it('sums multiple lines for the same item_code before checking availability', () => {
    const result = computeStockDecrements(
      [
        { item_code: 'DRUG-A', qty: 3 },
        { item_code: 'DRUG-A', qty: 4 },
      ],
      new Map([['DRUG-A', 10]]),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.decrements.get('DRUG-A')).toBe(3);
    }
  });

  it('succeeds exactly at the boundary (requested == available)', () => {
    const result = computeStockDecrements(
      [{ item_code: 'DRUG-A', qty: 10 }],
      new Map([['DRUG-A', 10]]),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.decrements.get('DRUG-A')).toBe(0);
    }
  });

  it('rejects the whole batch when any single item is short, with shortage detail', () => {
    const result = computeStockDecrements(
      [
        { item_code: 'DRUG-A', qty: 5 },
        { item_code: 'DRUG-B', qty: 50 },
      ],
      new Map([
        ['DRUG-A', 100],
        ['DRUG-B', 20],
      ]),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.shortages).toEqual([{ item_code: 'DRUG-B', requested: 50, available: 20 }]);
    }
  });

  it('treats an unknown item_code as zero stock (always a shortage)', () => {
    const result = computeStockDecrements(
      [{ item_code: 'UNKNOWN', qty: 1 }],
      new Map([['DRUG-A', 100]]),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.shortages).toEqual([{ item_code: 'UNKNOWN', requested: 1, available: 0 }]);
    }
  });
});
