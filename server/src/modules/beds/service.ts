import { db } from '../../db/knex.js';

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
        'admissions.id as admission_id',
        'patients.mrn as occupant_mrn',
        'patients.full_name as occupant_name',
      )
      .orderBy(['departments.name', 'beds.bed_id']);
  },
};
