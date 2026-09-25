import { describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from './pin.js';

describe('hashPin / verifyPin', () => {
  it('verifies the correct PIN against its hash', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('1234', hash)).toBe(true);
  });

  it('rejects an incorrect PIN', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('0000', hash)).toBe(false);
  });

  it('produces a different hash each time (random salt)', async () => {
    const [hashA, hashB] = await Promise.all([hashPin('1234'), hashPin('1234')]);
    expect(hashA).not.toBe(hashB);
  });

  it('rejects a malformed stored hash', async () => {
    expect(await verifyPin('1234', 'not-a-valid-hash')).toBe(false);
  });
});
