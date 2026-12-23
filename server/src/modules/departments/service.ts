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
};
