import { describe, expect, it } from 'vitest';
import { isTransientError } from './transient.js';

describe('isTransientError', () => {
  it('retries connection and deadlock failures but not invalid data', () => {
    expect(isTransientError({ code: '08006' })).toBe(true);
    expect(isTransientError({ code: '40P01' })).toBe(true);
    expect(isTransientError({ code: 'ECONNREFUSED' })).toBe(true);
    expect(isTransientError({ code: '23503' })).toBe(false);
    expect(isTransientError(new Error('Record not found'))).toBe(false);
  });
});
