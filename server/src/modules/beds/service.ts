import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CreateBedInput {
  bed_id: string;
  ward_id: string;
  tier?: string;
  is_isolation?: boolean;
}

export interface UpdateBedInput {
  bed_id?: string;
  ward_id?: string;
  tier?: string;
  is_isolation?: boolean;
  status?: 'available' | 'needs_cleaning' | 'maintenance';
}

export class BedConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BedConflictError';
  }
}

/**
 * Ward dashboard read model (guide Phase 2 step 12) — the bed row itself
 * *is* the occupancy state, kept in sync transactionally by
 * admissionsService.admit()/discharge(). No separate "occupancy" table.
 */
export const bedsService = {
  async listWard() {
    return db('beds')
      .leftJoin('departments', 'beds.ward_id', 'departments.id')
      .leftJoin('admissions', function joinActiveAdmission() {
        this.on('admissions.bed_id', '=', 'beds.id').andOnNull('admissions.discharge_date');
      })
      .leftJoin('patients', 'admissions.patient_id', 'patients.id')
      .where('beds.is_deleted', false)
      .select(
        'beds.id',
        'beds.bed_id',
        'beds.ward_id',
        'departments.name as ward_name',
        'beds.status',
        'beds.tier',
        'beds.is_isolation',
        'admissions.id as admission_id',
        'patients.mrn as occupant_mrn',
        'patients.full_name as occupant_name',
      )
      .orderBy(['departments.name', 'beds.bed_id']);
  },

  async create(input: CreateBedInput, actorId: string) {
    const bedCode = input.bed_id.trim();
    const existing = await db('beds').where({ bed_id: bedCode, is_deleted: false }).first();
    if (existing) {
      throw new BedConflictError(`Bed ${bedCode} already exists`);
    }

    const ward = await db('departments').where({ id: input.ward_id }).first();
    if (!ward) {
      throw new BedConflictError('Selected ward not found');
    }

    return db.transaction(async (trx) => {
      const [bed] = await trx('beds')
        .insert({
          bed_id: bedCode,
          ward_id: input.ward_id,
          tier: input.tier ?? 'general',
          is_isolation: Boolean(input.is_isolation),
          status: 'available',
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'beds', recordId: bed.id, action: 'create' },
        trx,
      );

      return { ...bed, ward_name: ward.name };
    });
  },

  async update(id: string, patch: UpdateBedInput, actorId: string) {
    return db.transaction(async (trx) => {
      const current = await trx('beds').where({ id, is_deleted: false }).first();
      if (!current) return null;

      if (current.status === 'occupied' && (patch.ward_id !== undefined || patch.status !== undefined)) {
        throw new BedConflictError('Cannot change ward or status of an occupied bed');
      }

      const changes: Record<string, unknown> = {};
      if (patch.bed_id !== undefined) changes.bed_id = patch.bed_id.trim();
      if (patch.ward_id !== undefined) changes.ward_id = patch.ward_id;
      if (patch.tier !== undefined) changes.tier = patch.tier;
      if (patch.is_isolation !== undefined) changes.is_isolation = Boolean(patch.is_isolation);
      if (patch.status !== undefined) changes.status = patch.status;

      const [updated] = await trx('beds')
        .where({ id })
        .update({
          ...changes,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'beds', recordId: id, action: 'update' },
        trx,
      );

      return updated;
    });
  },

  async remove(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const current = await trx('beds').where({ id, is_deleted: false }).first();
      if (!current) return false;

      if (current.status === 'occupied') {
        throw new BedConflictError('Cannot delete an occupied bed');
      }

      await trx('beds')
        .where({ id })
        .update({
          is_deleted: true,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'beds', recordId: id, action: 'delete' },
        trx,
      );

      return true;
    });
  },
};
