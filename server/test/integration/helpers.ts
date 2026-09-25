import jwt from 'jsonwebtoken';
import type { Role } from '@hms/shared';
import { db } from '../../src/db/knex.js';
import { env } from '../../src/config/env.js';
import { TEST_ADMIN_STAFF_ID } from './globalSetup.js';

async function getTestAdminId(): Promise<string> {
  const row = await db('staff').where({ staff_id: TEST_ADMIN_STAFF_ID }).first();
  if (!row) {
    throw new Error('Integration test admin staff row not found — did globalSetup run?');
  }
  return row.id as string;
}

/**
 * Signs a JWT for tests. Defaults to the seeded SystemAdministrator staff
 * row (a real staff.id, safe for anything that hits recordAuditLog). Pass
 * an explicit `id` only for permission-denial tests where the request is
 * expected to be rejected before it ever reaches a DB write.
 */
export async function signTestToken(
  overrides: { role?: Role; id?: string; staffId?: string } = {},
): Promise<string> {
  const id = overrides.id ?? (await getTestAdminId());
  return jwt.sign(
    {
      id,
      staffId: overrides.staffId ?? TEST_ADMIN_STAFF_ID,
      role: overrides.role ?? 'SystemAdministrator',
    },
    env.jwtSecret,
    { expiresIn: '10m' },
  );
}
