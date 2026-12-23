import { describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from './pin.js';
import { TokenReplayAttackError } from './service.js';

describe('Auth Security Primitives & Errors', () => {
  it('correctly hashes and verifies clinician PINs', async () => {
    const hash = await hashPin('1111');
    expect(await verifyPin('1111', hash)).toBe(true);
    expect(await verifyPin('2222', hash)).toBe(false);
  });

  it('instantiates TokenReplayAttackError with correct name and message', () => {
    const error = new TokenReplayAttackError();
    expect(error.name).toBe('TokenReplayAttackError');
    expect(error.message).toContain('Refresh token reuse detected');
  });
});
