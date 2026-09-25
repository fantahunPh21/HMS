import { describe, expect, it } from 'vitest';
import { generateDocumentId, parseDocumentId } from '../idFormats.js';

describe('generateDocumentId', () => {
  it('formats as HMS-<PREFIX>-<YYYY>-#####', () => {
    expect(generateDocumentId('MRN', 2026, 42)).toBe('HMS-MRN-2026-00042');
  });

  it('pads the sequence to 5 digits', () => {
    expect(generateDocumentId('OPD', 2026, 1)).toBe('HMS-OPD-2026-00001');
  });

  it('supports the full 5-digit range without truncating', () => {
    expect(generateDocumentId('INV', 2026, 99999)).toBe('HMS-INV-2026-99999');
  });

  it('rejects a sequence that would overflow the 5-digit width', () => {
    expect(() => generateDocumentId('INV', 2026, 100000)).toThrow(RangeError);
  });

  it('rejects a non-positive sequence', () => {
    expect(() => generateDocumentId('LAB', 2026, 0)).toThrow(RangeError);
  });

  it('rejects a non-4-digit year', () => {
    expect(() => generateDocumentId('RX', 26, 1)).toThrow(RangeError);
  });
});

describe('parseDocumentId', () => {
  it('round-trips a generated id', () => {
    const id = generateDocumentId('REF', 2026, 7);
    expect(parseDocumentId(id)).toEqual({ prefix: 'REF', year: 2026, sequence: 7 });
  });

  it('returns null for a malformed id', () => {
    expect(parseDocumentId('not-an-id')).toBeNull();
  });
});
