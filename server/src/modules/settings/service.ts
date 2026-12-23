import type { HospitalSettings, UpdateHospitalSettingsInput } from '@hms/shared';
import { DEFAULT_HOSPITAL_SETTINGS } from '@hms/shared';
import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export const settingsService = {
  async getSettings(): Promise<HospitalSettings> {
    const existing = await db('hospital_settings').first();
    if (existing) {
      return {
        ...existing,
        opd_consultation_fee: Number(existing.opd_consultation_fee),
      };
    }

    // Fallback insertion if empty
    const [created] = await db('hospital_settings')
      .insert(DEFAULT_HOSPITAL_SETTINGS)
      .returning('*');

    return {
      ...created,
      opd_consultation_fee: Number(created.opd_consultation_fee),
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
      if (input.opd_consultation_fee !== undefined) {
        const fee = Number(input.opd_consultation_fee);
        if (!isNaN(fee) && fee >= 0) {
          updateData.opd_consultation_fee = fee;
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
        opd_consultation_fee: Number(updated.opd_consultation_fee),
      };
    });
  },
};
