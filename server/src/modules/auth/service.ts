import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@hms/shared';
import { db } from '../../db/knex.js';
import { env } from '../../config/env.js';
import { verifyPin } from './pin.js';

export interface RequestMetadata {
  userAgent?: string;
  ipAddress?: string;
  deviceId?: string;
}

export interface AuthTokensResult {
  token: string;
  refreshToken: string;
  expiresIn: number; // in seconds (e.g. 900 for 15m)
  staff: { id: string; staffId: string; name: string; role: Role };
}

export class TokenReplayAttackError extends Error {
  constructor() {
    super('Refresh token reuse detected. All sessions in token family have been revoked.');
    this.name = 'TokenReplayAttackError';
  }
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateSecureRandomToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

export const authService = {
  /**
   * Primary staff login (staff_id + PIN).
   * Generates a 15-minute access token and a rotating refresh token stored in staff_refresh_tokens.
   */
  async login(
    staffId: string,
    pin: string,
    metadata?: RequestMetadata,
  ): Promise<AuthTokensResult | null> {
    const staff = await db('staff')
      .select('id', 'staff_id', 'name', 'role', 'active', 'pin_hash')
      .where({ staff_id: staffId })
      .first();

    if (!staff || !staff.active || !staff.pin_hash) return null;
    if (!(await verifyPin(pin, staff.pin_hash))) return null;

    return this.createTokenPairForStaff(staff, metadata);
  },

  /**
   * Internal helper to create and persist an access + refresh token pair.
   */
  async createTokenPairForStaff(
    staff: { id: string; staff_id: string; name: string; role: Role },
    metadata?: RequestMetadata,
    familyId?: string,
  ): Promise<AuthTokensResult> {
    const accessToken = jwt.sign(
      { id: staff.id, staffId: staff.staff_id, role: staff.role },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
    );

    const rawRefreshToken = generateSecureRandomToken();
    const tokenHash = hashToken(rawRefreshToken);
    const activeFamilyId = familyId || crypto.randomUUID();
    const refreshExpiryDays = 7;
    const expiresAt = new Date(Date.now() + refreshExpiryDays * 24 * 60 * 60 * 1000);

    await db('staff_refresh_tokens').insert({
      staff_id: staff.id,
      token_hash: tokenHash,
      family_id: activeFamilyId,
      device_id: metadata?.deviceId || null,
      user_agent: metadata?.userAgent || null,
      ip_address: metadata?.ipAddress || null,
      expires_at: expiresAt,
    });

    return {
      token: accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: 15 * 60, // 15 minutes
      staff: { id: staff.id, staffId: staff.staff_id, name: staff.name, role: staff.role },
    };
  },

  /**
   * Refresh token rotation endpoint with reuse/replay attack detection.
   */
  async rotateRefreshToken(
    rawRefreshToken: string,
    metadata?: RequestMetadata,
  ): Promise<AuthTokensResult | null> {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') return null;

    const tokenHash = hashToken(rawRefreshToken);
    const storedToken = await db('staff_refresh_tokens')
      .where({ token_hash: tokenHash })
      .first();

    if (!storedToken) {
      return null;
    }

    // REPLAY ATTACK DETECTION:
    // If a token that has already been revoked or replaced is presented again,
    // an attacker may be attempting a token reuse attack. Revoke the entire family!
    if (storedToken.revoked_at !== null || storedToken.replaced_by_token_id !== null) {
      await db('staff_refresh_tokens')
        .where({ family_id: storedToken.family_id })
        .update({ revoked_at: db.fn.now(), updated_at: db.fn.now() });

      throw new TokenReplayAttackError();
    }

    // Check expiry
    if (new Date(storedToken.expires_at).getTime() < Date.now()) {
      return null;
    }

    // Fetch active staff
    const staff = await db('staff')
      .select('id', 'staff_id', 'name', 'role', 'active')
      .where({ id: storedToken.staff_id })
      .first();

    if (!staff || !staff.active) {
      return null;
    }

    return db.transaction(async (trx) => {
      // 1. Generate new token pair under same family
      const accessToken = jwt.sign(
        { id: staff.id, staffId: staff.staff_id, role: staff.role },
        env.jwtSecret,
        { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
      );

      const newRawRefreshToken = generateSecureRandomToken();
      const newTokenHash = hashToken(newRawRefreshToken);
      const refreshExpiryDays = 7;
      const expiresAt = new Date(Date.now() + refreshExpiryDays * 24 * 60 * 60 * 1000);

      const [newStoredToken] = await trx('staff_refresh_tokens')
        .insert({
          staff_id: staff.id,
          token_hash: newTokenHash,
          family_id: storedToken.family_id,
          device_id: metadata?.deviceId || storedToken.device_id,
          user_agent: metadata?.userAgent || storedToken.user_agent,
          ip_address: metadata?.ipAddress || storedToken.ip_address,
          expires_at: expiresAt,
        })
        .returning('*');

      // 2. Invalidate previous refresh token and link replacement
      await trx('staff_refresh_tokens')
        .where({ id: storedToken.id })
        .update({
          revoked_at: trx.fn.now(),
          replaced_by_token_id: newStoredToken.id,
          updated_at: trx.fn.now(),
        });

      return {
        token: accessToken,
        refreshToken: newRawRefreshToken,
        expiresIn: 15 * 60,
        staff: { id: staff.id, staffId: staff.staff_id, name: staff.name, role: staff.role },
      };
    });
  },

  /**
   * Revoke a single refresh token on logout.
   */
  async revokeRefreshToken(rawRefreshToken: string): Promise<boolean> {
    if (!rawRefreshToken) return false;
    const tokenHash = hashToken(rawRefreshToken);
    const count = await db('staff_refresh_tokens')
      .where({ token_hash: tokenHash })
      .update({ revoked_at: db.fn.now(), updated_at: db.fn.now() });

    return count > 0;
  },

  /**
   * Revoke all active sessions for a staff member (e.g. security reset, lost device).
   */
  async revokeAllStaffSessions(staffId: string): Promise<number> {
    return db('staff_refresh_tokens')
      .where({ staff_id: staffId })
      .whereNull('revoked_at')
      .update({ revoked_at: db.fn.now(), updated_at: db.fn.now() });
  },

  /**
   * Quick-switch staff on a shared terminal.
   */
  async quickSwitch(
    staffId: string,
    pin: string,
    metadata?: RequestMetadata,
  ): Promise<AuthTokensResult | null> {
    return this.login(staffId, pin, metadata);
  },
};

// Export legacy login for backward compatibility
export const login = authService.login.bind(authService);
export type LoginResult = AuthTokensResult;
