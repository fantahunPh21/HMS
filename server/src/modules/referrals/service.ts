import type { Knex } from 'knex';
import type { CreateReferralInput, ReferralDirection, ReferralStatus } from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export class ReferralNotFoundError extends Error {
  constructor() {
    super('Referral not found');
    this.name = 'ReferralNotFoundError';
  }
}

export class InvalidReferralStatusError extends Error {
  constructor(status: string) {
    super(`Invalid referral status: ${status}`);
    this.name = 'InvalidReferralStatusError';
  }
}

const REFERRAL_COLUMNS = [
  'referrals.id',
  'referrals.referral_id',
  'referrals.patient_id',
  'patients.mrn as patient_mrn',
  'patients.full_name as patient_name',
  'referrals.direction',
  'referrals.facility',
  'referrals.reason',
  'referrals.status',
  'referrals.version',
  'referrals.created_at',
  'referrals.updated_at',
];

function referralQuery(executor: Knex | Knex.Transaction = db) {
  return executor('referrals')
    .join('patients', 'referrals.patient_id', 'patients.id');
}

async function getByIdWith(executor: Knex | Knex.Transaction, id: string) {
  return referralQuery(executor)
    .select(REFERRAL_COLUMNS)
    .where((qb) => {
      qb.where('referrals.id', id).orWhere('referrals.referral_id', id);
    })
    .first();
}

export interface ListReferralsFilter {
  direction?: ReferralDirection;
  status?: ReferralStatus;
  patient_id?: string;
}

/**
 * Referrals service — structured referral-out summary generation, referral-in intake,
 * and status tracking (guide Phase 2 step 14).
 */
export const referralsService = {
  async create(input: CreateReferralInput, actorId: string) {
    return db.transaction(async (trx) => {
      const referralId = await generateNextDocumentId('REF');

      const [referral] = await trx('referrals')
        .insert({
          patient_id: input.patient_id,
          direction: input.direction,
          facility: input.facility.trim(),
          reason: input.reason?.trim() ?? null,
          referral_id: referralId,
          status: 'open',
        })
        .returning('id');

      await recordAuditLog(
        { userId: actorId, tableName: 'referrals', recordId: referral.id, action: 'create' },
        trx,
      );

      return getByIdWith(trx, referral.id);
    });
  },

  async list(filter?: ListReferralsFilter) {
    const q = referralQuery().select(REFERRAL_COLUMNS).where('referrals.is_deleted', false);

    if (filter?.direction) {
      q.andWhere('referrals.direction', filter.direction);
    }
    if (filter?.status) {
      q.andWhere('referrals.status', filter.status);
    }
    if (filter?.patient_id) {
      q.andWhere('referrals.patient_id', filter.patient_id);
    }

    return q.orderBy('referrals.created_at', 'desc');
  },

  async getById(id: string) {
    return getByIdWith(db, id);
  },

  async updateStatus(id: string, status: ReferralStatus, actorId: string) {
    if (!['open', 'completed', 'cancelled'].includes(status)) {
      throw new InvalidReferralStatusError(status);
    }

    return db.transaction(async (trx) => {
      const existing = await trx('referrals').where({ id }).first();
      if (!existing) {
        throw new ReferralNotFoundError();
      }

      await trx('referrals')
        .where({ id })
        .update({
          status,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'referrals', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async listFacilities() {
    return db('referral_facilities').orderBy('name');
  },

  async createFacility(
    input: { name: string; facility_type?: string; phone?: string; address?: string },
    actorId: string,
  ) {
    return db.transaction(async (trx) => {
      const [created] = await trx('referral_facilities')
        .insert({
          name: input.name.trim(),
          facility_type: input.facility_type?.trim() || 'Hospital',
          phone: input.phone?.trim() || null,
          address: input.address?.trim() || null,
          active: true,
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'referral_facilities', recordId: created.id, action: 'create' },
        trx,
      );

      return created;
    });
  },

  async updateFacility(
    id: string,
    patch: { name?: string; facility_type?: string; phone?: string | null; address?: string | null; active?: boolean },
    actorId: string,
  ) {
    const changes: Record<string, unknown> = { updated_at: db.fn.now() };
    if (patch.name !== undefined) changes.name = patch.name.trim();
    if (patch.facility_type !== undefined) changes.facility_type = patch.facility_type.trim();
    if (patch.phone !== undefined) changes.phone = patch.phone ? patch.phone.trim() : null;
    if (patch.address !== undefined) changes.address = patch.address ? patch.address.trim() : null;
    if (patch.active !== undefined) changes.active = Boolean(patch.active);

    return db.transaction(async (trx) => {
      const [updated] = await trx('referral_facilities')
        .where({ id })
        .update(changes)
        .returning('*');

      if (!updated) return null;

      await recordAuditLog(
        { userId: actorId, tableName: 'referral_facilities', recordId: id, action: 'update' },
        trx,
      );

      return updated;
    });
  },

  async deleteFacility(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const count = await trx('referral_facilities').where({ id }).del();
      if (!count) return false;

      await recordAuditLog(
        { userId: actorId, tableName: 'referral_facilities', recordId: id, action: 'delete' },
        trx,
      );

      return true;
    });
  },
};
