import type { Role } from '@hms/shared';
import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';
import { hashPin } from '../auth/pin.js';

export interface CreateStaffInput {
  staff_id: string;
  name: string;
  role: Role;
  department_id?: string;
  /** Plaintext PIN, hashed before storage. Optional — a staff member without one just can't log in yet. */
  pin?: string;
}

export interface UpdateStaffInput {
  name?: string;
  role?: Role;
  department_id?: string;
  active?: boolean;
  pin?: string;
}

/** Columns safe to return over the API — deliberately excludes pin_hash. */
const PUBLIC_COLUMNS = [
  'id',
  'staff_id',
  'name',
  'role',
  'department_id',
  'active',
  'created_at',
  'updated_at',
];

/**
 * Staff onboarding/role assignment — guide Phase 1 step 2, PIN handling
 * pulled forward from step 8. `create`/`update` run inside a transaction
 * with their audit_log write so the two commit or roll back together.
 */
export const staffService = {
  async create(input: CreateStaffInput, actorId: string) {
    const row = {
      staff_id: input.staff_id,
      name: input.name,
      role: input.role,
      ...(input.department_id !== undefined ? { department_id: input.department_id } : {}),
      ...(input.pin ? { pin_hash: await hashPin(input.pin) } : {}),
    };

    return db.transaction(async (trx) => {
      const [staff] = await trx('staff').insert(row).returning(PUBLIC_COLUMNS);

      await recordAuditLog(
        { userId: actorId, tableName: 'staff', recordId: staff.id, action: 'create' },
        trx,
      );

      return staff;
    });
  },

  async list() {
    return db('staff').select(PUBLIC_COLUMNS).orderBy('name').limit(50);
  },

  async getById(id: string) {
    return db('staff').select(PUBLIC_COLUMNS).where({ id }).first();
  },

  async update(id: string, patch: UpdateStaffInput, actorId: string) {
    const changes: Record<string, unknown> = {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.department_id !== undefined ? { department_id: patch.department_id } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
      ...(patch.pin ? { pin_hash: await hashPin(patch.pin) } : {}),
    };

    return db.transaction(async (trx) => {
      const [staff] = await trx('staff')
        .where({ id })
        .update({ ...changes, updated_at: trx.fn.now() })
        .returning(PUBLIC_COLUMNS);

      if (!staff) return undefined;

      if (patch.active === false) {
        await trx('staff_refresh_tokens')
          .where({ staff_id: id })
          .whereNull('revoked_at')
          .update({ revoked_at: trx.fn.now(), updated_at: trx.fn.now() });
      }

      await recordAuditLog(
        { userId: actorId, tableName: 'staff', recordId: id, action: 'update' },
        trx,
      );

      return staff;
    });
  },
};
