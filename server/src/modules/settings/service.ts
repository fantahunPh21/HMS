import type {
  HospitalSettings,
  ServiceFee,
  ServiceFeeCategory,
  UpdateHospitalSettingsInput,
} from '@hms/shared';
import { DEFAULT_HOSPITAL_SETTINGS } from '@hms/shared';
import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export const settingsService = {
  async getSettings(): Promise<HospitalSettings> {
    const existing = await db('hospital_settings').first();
    if (existing) {
      return {
        ...existing,
        registration_fee: Number(existing.registration_fee ?? 50),
        opd_consultation_fee: Number(existing.opd_consultation_fee),
        default_lab_fee: Number(existing.default_lab_fee ?? 100),
      };
    }

    // Fallback insertion if empty
    const [created] = await db('hospital_settings')
      .insert(DEFAULT_HOSPITAL_SETTINGS)
      .returning('*');

    return {
      ...created,
      registration_fee: Number(created.registration_fee ?? 50),
      opd_consultation_fee: Number(created.opd_consultation_fee),
      default_lab_fee: Number(created.default_lab_fee ?? 100),
    };
  },

  async updateSettings(
    input: UpdateHospitalSettingsInput,
    actorId: string,
  ): Promise<HospitalSettings> {
    return db.transaction(async (trx) => {
      let current = await trx('hospital_settings').first();
      if (!current) {
        const [inserted] = await trx('hospital_settings')
          .insert(DEFAULT_HOSPITAL_SETTINGS)
          .returning('*');
        current = inserted;
      }

      const updateData: Record<string, unknown> = {
        updated_at: trx.fn.now(),
        version: trx.raw('version + 1'),
      };

      if (input.hospital_name !== undefined) updateData.hospital_name = input.hospital_name.trim();
      if (input.hospital_subtitle !== undefined) updateData.hospital_subtitle = input.hospital_subtitle.trim();
      if (input.facility_code !== undefined) updateData.facility_code = input.facility_code.trim();
      if (input.logo_url !== undefined) updateData.logo_url = input.logo_url;
      if (input.phone !== undefined) updateData.phone = input.phone ? input.phone.trim() : null;
      if (input.email !== undefined) updateData.email = input.email ? input.email.trim() : null;
      if (input.address !== undefined) updateData.address = input.address ? input.address.trim() : null;
      if (input.region !== undefined) updateData.region = input.region ? input.region.trim() : null;
      if (input.woreda !== undefined) updateData.woreda = input.woreda ? input.woreda.trim() : null;
      if (input.currency_code !== undefined) updateData.currency_code = input.currency_code.trim();
      if (input.registration_fee !== undefined) {
        const fee = Number(input.registration_fee);
        if (!isNaN(fee) && fee >= 0) {
          updateData.registration_fee = fee;
        }
      }
      if (input.opd_consultation_fee !== undefined) {
        const fee = Number(input.opd_consultation_fee);
        if (!isNaN(fee) && fee >= 0) {
          updateData.opd_consultation_fee = fee;
        }
      }
      if (input.default_lab_fee !== undefined) {
        const fee = Number(input.default_lab_fee);
        if (!isNaN(fee) && fee >= 0) {
          updateData.default_lab_fee = fee;
        }
      }
      if (input.receipt_header_text !== undefined) updateData.receipt_header_text = input.receipt_header_text;
      if (input.receipt_footer_text !== undefined) updateData.receipt_footer_text = input.receipt_footer_text;
      if (input.offline_sync_interval_seconds !== undefined) {
        const interval = Number(input.offline_sync_interval_seconds);
        if (!isNaN(interval) && interval > 0) {
          updateData.offline_sync_interval_seconds = interval;
        }
      }

      await trx('hospital_settings').where({ id: current.id }).update(updateData);

      await recordAuditLog(
        {
          userId: actorId,
          tableName: 'hospital_settings',
          recordId: current.id,
          action: 'update',
        },
        trx,
      );

      const updated = await trx('hospital_settings').where({ id: current.id }).first();
      return {
        ...updated,
        registration_fee: Number(updated.registration_fee ?? 50),
        opd_consultation_fee: Number(updated.opd_consultation_fee),
        default_lab_fee: Number(updated.default_lab_fee ?? 100),
      };
    });
  },

  async listServiceFees(): Promise<ServiceFee[]> {
    const rows = await db('service_fees').orderBy(['category', 'service_name']);
    return rows.map((r) => ({ ...r, unit_price: Number(r.unit_price) }));
  },

  async createServiceFee(
    input: {
      service_code: string;
      service_name: string;
      category?: ServiceFeeCategory;
      unit_price: number;
    },
    actorId: string,
  ): Promise<ServiceFee> {
    return db.transaction(async (trx) => {
      const [created] = await trx('service_fees')
        .insert({
          service_code: input.service_code.trim().toUpperCase(),
          service_name: input.service_name.trim(),
          category: input.category ?? 'other',
          unit_price: Number(input.unit_price),
          active: true,
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'service_fees', recordId: created.id, action: 'create' },
        trx,
      );

      return { ...created, unit_price: Number(created.unit_price) };
    });
  },

  async updateServiceFee(
    id: string,
    patch: Partial<{
      service_code: string;
      service_name: string;
      category: ServiceFeeCategory;
      unit_price: number;
      active: boolean;
    }>,
    actorId: string,
  ): Promise<ServiceFee | null> {
    const changes: Record<string, unknown> = { updated_at: db.fn.now() };
    if (patch.service_code !== undefined) changes.service_code = patch.service_code.trim().toUpperCase();
    if (patch.service_name !== undefined) changes.service_name = patch.service_name.trim();
    if (patch.category !== undefined) changes.category = patch.category;
    if (patch.unit_price !== undefined) changes.unit_price = Number(patch.unit_price);
    if (patch.active !== undefined) changes.active = Boolean(patch.active);

    return db.transaction(async (trx) => {
      const [updated] = await trx('service_fees')
        .where({ id })
        .update(changes)
        .returning('*');

      if (!updated) return null;

      await recordAuditLog(
        { userId: actorId, tableName: 'service_fees', recordId: id, action: 'update' },
        trx,
      );

      return { ...updated, unit_price: Number(updated.unit_price) };
    });
  },

  async deleteServiceFee(id: string, actorId: string): Promise<boolean> {
    return db.transaction(async (trx) => {
      const count = await trx('service_fees').where({ id }).del();
      if (!count) return false;

      await recordAuditLog(
        { userId: actorId, tableName: 'service_fees', recordId: id, action: 'delete' },
        trx,
      );

      return true;
    });
  },
};
