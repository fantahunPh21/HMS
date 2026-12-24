import type { DepartmentType } from '@hms/shared';
import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CreateDepartmentInput {
  name: string;
  type: DepartmentType;
}

/**
 * Department master data — guide Phase 1 step 2. Mostly static reference
 * data. `create` runs inside a transaction with its audit_log write so the
 * two commit or roll back together.
 */
export const departmentsService = {
  async create(input: CreateDepartmentInput, actorId: string) {
    return db.transaction(async (trx) => {
      const [department] = await trx('departments').insert(input).returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'departments', recordId: department.id, action: 'create' },
        trx,
      );

      return department;
    });
  },

  async list() {
    return db('departments').orderBy('name').limit(50);
  },

  async update(id: string, patch: Partial<CreateDepartmentInput>, actorId: string) {
    const changes: Partial<CreateDepartmentInput> = {};
    if (patch.name !== undefined) changes.name = patch.name.trim();
    if (patch.type !== undefined) changes.type = patch.type;

    return db.transaction(async (trx) => {
      const [department] = await trx('departments')
        .where({ id })
        .update(changes)
        .returning('*');

      if (!department) return undefined;

      await recordAuditLog(
        { userId: actorId, tableName: 'departments', recordId: id, action: 'update' },
        trx,
      );

      return department;
    });
  },
};
