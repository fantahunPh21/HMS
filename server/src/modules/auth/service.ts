import jwt from 'jsonwebtoken';
import type { Role } from '@hms/shared';
import { db } from '../../db/knex.js';
import { env } from '../../config/env.js';
import { verifyPin } from './pin.js';

export interface LoginResult {
  token: string;
  staff: { id: string; staffId: string; name: string; role: Role };
}

/**
 * Minimal login (Phase 1 Step 3 pull-forward of guide Step 8): staff_id +
 * PIN in, a short-lived JWT out. Every failure mode (unknown staff_id,
 * inactive, no PIN set, wrong PIN) returns `null` and the route responds
 * with the same 401 — never reveal which part was wrong.
 */
export async function login(staffId: string, pin: string): Promise<LoginResult | null> {
  const staff = await db('staff')
    .select('id', 'staff_id', 'name', 'role', 'active', 'pin_hash')
    .where({ staff_id: staffId })
    .first();

  if (!staff || !staff.active || !staff.pin_hash) return null;
  if (!(await verifyPin(pin, staff.pin_hash))) return null;

  const token = jwt.sign(
    { id: staff.id, staffId: staff.staff_id, role: staff.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
  );

  return {
    token,
    staff: { id: staff.id, staffId: staff.staff_id, name: staff.name, role: staff.role },
  };
}
