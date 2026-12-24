import type { Knex } from 'knex';
import type {
  Vitals,
  AdmissionOrder,
  BedStay,
  VitalsObservation,
  NursingNote,
  InpatientProgressNote,
  InpatientMedicationOrder,
  MarAdministrationRecord,
  SbarHandover,
  DischargeClearanceReport,
  DischargeType,
  DeathDetails,
  BedTier,
  AdmissionUrgency,
} from '@hms/shared';
import { calculateNews2 } from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CreateAdmissionOrderInput {
  patient_id: string;
  source_encounter_type: 'opd_visit' | 'emergency' | 'direct';
  source_encounter_id?: string | null;
  primary_diagnosis_code?: string | null;
  primary_diagnosis_name?: string | null;
  target_ward_id?: string | null;
  target_bed_tier: BedTier;
  urgency: AdmissionUrgency;
  clinical_indication: string;
  special_precautions?: string | null;
}

export interface AdmitInput {
  patient_id: string;
  ward_id: string;
  bed_id: string;
  admission_order_id?: string | null;
  deposit_amount?: number;
  payer_category?: string;
}

export interface TransferBedInput {
  destination_ward_id: string;
  destination_bed_id: string;
  transfer_reason: string;
}

export interface VitalsObservationInput {
  observed_at?: string;
  vitals: Vitals;
  notes?: string;
}

export interface NursingNoteInput {
  category: 'routine_care' | 'wound_dressing' | 'intake_output' | 'incident' | 'doctor_communication';
  note: string;
  pain_score?: number;
  fluid_intake_ml?: number;
  fluid_output_ml?: number;
}

export interface ProgressNoteInput {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  diet_orders?: string;
  resuscitation_status?: 'full_code' | 'dnr' | 'limited';
}

export interface CreateInpatientMedOrderInput {
  item_id?: string | null;
  drug_name: string;
  dosage: string;
  route: 'oral' | 'iv' | 'im' | 'sc' | 'topical' | 'inhalation' | 'rectal';
  frequency: string;
  schedule_times?: string[];
  is_high_alert?: boolean;
  is_prn?: boolean;
  prn_max_doses_24h?: number;
  start_date?: string;
  end_date?: string;
}

export interface AdministerMarDoseInput {
  order_id: string;
  scheduled_time: string;
  status: 'given' | 'held' | 'refused' | 'missed';
  dose_given?: string;
  batch_number?: string;
  stock_location_id?: string;
  reason_held_or_refused?: string;
  co_signed_by_id?: string;
}

export interface DischargeInput {
  discharge_type: DischargeType;
  discharge_summary: string;
  death_details?: DeathDetails;
  clearance_override_reason?: string;
}

export class BedNotAvailableError extends Error {
  constructor(message = 'This bed is not available') {
    super(message);
    this.name = 'BedNotAvailableError';
  }
}

export class PatientAlreadyAdmittedError extends Error {
  constructor() {
    super('This patient currently has an active admission');
    this.name = 'PatientAlreadyAdmittedError';
  }
}

export class AlreadyDischargedError extends Error {
  constructor() {
    super('This admission has already been discharged');
    this.name = 'AlreadyDischargedError';
  }
}

const ADMISSION_COLUMNS = [
  'admissions.id',
  'admissions.admission_id',
  'admissions.admission_order_id',
  'admissions.patient_id',
  'patients.mrn',
  'patients.full_name',
  'patients.full_name_amharic',
  'admissions.ward_id',
  'departments.name as ward_name',
  'admissions.bed_id',
  'beds.bed_id as bed_code',
  'beds.tier as bed_tier',
  'admissions.admission_status',
  'admissions.admit_date',
  'admissions.discharge_date',
  'admissions.discharge_type',
  'admissions.discharge_summary',
  'admissions.death_details',
  'admissions.deposit_amount',
  'admissions.payer_category',
  'admissions.chart_entries',
  'admissions.version',
  'admissions.created_at',
  'admissions.updated_at',
];

function admissionQuery(executor: Knex | Knex.Transaction = db) {
  return executor('admissions')
    .join('patients', 'admissions.patient_id', 'patients.id')
    .leftJoin('departments', 'admissions.ward_id', 'departments.id')
    .leftJoin('beds', 'admissions.bed_id', 'beds.id');
}

async function getByIdWith(executor: Knex | Knex.Transaction, id: string) {
  return admissionQuery(executor).select(ADMISSION_COLUMNS).where('admissions.id', id).first();
}

export const admissionsService = {
  // --------------------------------------------------------------------------
  // 1. Admission Orders
  // --------------------------------------------------------------------------
  async createAdmissionOrder(input: CreateAdmissionOrderInput, doctorId: string) {
    const orderId = await generateNextDocumentId('ADMORD');
    const [order] = await db('admission_orders')
      .insert({
        order_id: orderId,
        patient_id: input.patient_id,
        source_encounter_type: input.source_encounter_type || 'opd_visit',
        source_encounter_id: input.source_encounter_id || null,
        admitting_doctor_id: doctorId,
        primary_diagnosis_code: input.primary_diagnosis_code || null,
        primary_diagnosis_name: input.primary_diagnosis_name || null,
        target_ward_id: input.target_ward_id || null,
        target_bed_tier: input.target_bed_tier || 'general',
        urgency: input.urgency || 'routine',
        clinical_indication: input.clinical_indication,
        special_precautions: input.special_precautions || null,
        status: 'pending',
      })
      .returning('*');

    await recordAuditLog({ userId: doctorId, tableName: 'admission_orders', recordId: order.id, action: 'create' });
    return order;
  },

  async listPendingAdmissionOrders() {
    return db('admission_orders')
      .join('patients', 'admission_orders.patient_id', 'patients.id')
      .join('staff', 'admission_orders.admitting_doctor_id', 'staff.id')
      .leftJoin('departments', 'admission_orders.target_ward_id', 'departments.id')
      .select(
        'admission_orders.*',
        'patients.mrn',
        'patients.full_name as patient_name',
        'staff.name as admitting_doctor_name',
        'departments.name as target_ward_name'
      )
      .where('admission_orders.status', 'pending')
      .orderBy('admission_orders.created_at', 'desc');
  },

  // --------------------------------------------------------------------------
  // 2. Admission & Bed Assignment
  // --------------------------------------------------------------------------
  async admit(input: AdmitInput, actorId: string) {
    return db.transaction(async (trx) => {
      // Check if patient already has an active admission
      const existing = await trx('admissions')
        .where({ patient_id: input.patient_id, is_deleted: false })
        .whereNull('discharge_date')
        .first();

      if (existing) {
        throw new PatientAlreadyAdmittedError();
      }

      // Check bed availability with row-level lock
      const bed = await trx('beds').where({ id: input.bed_id }).forUpdate().first();
      if (!bed || (bed.status !== 'available' && bed.status !== 'reserved')) {
        throw new BedNotAvailableError(`Bed is currently ${bed?.status || 'unknown'}`);
      }

      const admissionId = await generateNextDocumentId('ADM');

      const [admission] = await trx('admissions')
        .insert({
          admission_id: admissionId,
          admission_order_id: input.admission_order_id || null,
          patient_id: input.patient_id,
          ward_id: input.ward_id,
          bed_id: input.bed_id,
          admit_date: trx.fn.now(),
          admission_status: 'admitted',
          deposit_amount: input.deposit_amount || 0,
          payer_category: input.payer_category || 'cash',
          chart_entries: JSON.stringify([]),
        })
        .returning('*');

      // Create initial bed stay
      await trx('bed_stays').insert({
        admission_id: admission.id,
        ward_id: input.ward_id,
        bed_id: input.bed_id,
        started_at: trx.fn.now(),
      });

      // Mark bed as occupied
      await trx('beds')
        .where({ id: input.bed_id })
        .update({ status: 'occupied', version: trx.raw('version + 1'), updated_at: trx.fn.now() });

      // Update order if provided
      if (input.admission_order_id) {
        await trx('admission_orders')
          .where({ id: input.admission_order_id })
          .update({ status: 'admitted', updated_at: trx.fn.now() });
      }

      await recordAuditLog({ userId: actorId, tableName: 'admissions', recordId: admission.id, action: 'create' }, trx);

      return getByIdWith(trx, admission.id);
    });
  },

  async listActive() {
    return admissionQuery()
      .select(ADMISSION_COLUMNS)
      .where('admissions.is_deleted', false)
      .whereNull('admissions.discharge_date')
      .orderBy('admissions.admit_date', 'asc');
  },

  async getById(id: string) {
    return getByIdWith(db, id);
  },

  // --------------------------------------------------------------------------
  // 3. Bed Transfers
  // --------------------------------------------------------------------------
  async transferBed(admissionId: string, input: TransferBedInput, actorId: string) {
    return db.transaction(async (trx) => {
      const admission = await trx('admissions').where({ id: admissionId }).first();
      if (!admission || admission.discharge_date) {
        throw new AlreadyDischargedError();
      }

      const currentBedId = admission.bed_id;
      const targetBed = await trx('beds').where({ id: input.destination_bed_id }).forUpdate().first();
      if (!targetBed || targetBed.status !== 'available') {
        throw new BedNotAvailableError('Target destination bed is not available');
      }

      const now = new Date().toISOString();

      // Close current bed stay
      await trx('bed_stays')
        .where({ admission_id: admissionId })
        .whereNull('ended_at')
        .update({
          ended_at: now,
          transfer_reason: input.transfer_reason,
          sending_confirmed_by: actorId,
          receiving_confirmed_by: actorId,
          updated_at: now,
        });

      // Set old bed to needs_cleaning
      if (currentBedId) {
        await trx('beds')
          .where({ id: currentBedId })
          .update({ status: 'needs_cleaning', cleaning_requested_at: now, version: trx.raw('version + 1'), updated_at: now });
      }

      // Start new bed stay
      await trx('bed_stays').insert({
        admission_id: admissionId,
        ward_id: input.destination_ward_id,
        bed_id: input.destination_bed_id,
        started_at: now,
      });

      // Set target bed to occupied
      await trx('beds')
        .where({ id: input.destination_bed_id })
        .update({ status: 'occupied', version: trx.raw('version + 1'), updated_at: now });

      // Update admission record
      await trx('admissions')
        .where({ id: admissionId })
        .update({
          ward_id: input.destination_ward_id,
          bed_id: input.destination_bed_id,
          version: trx.raw('version + 1'),
          updated_at: now,
        });

      await recordAuditLog({ userId: actorId, tableName: 'admissions', recordId: admissionId, action: 'update' }, trx);
      return getByIdWith(trx, admissionId);
    });
  },

  // --------------------------------------------------------------------------
  // 4. Bed Cleaning State Machine
  // --------------------------------------------------------------------------
  async updateBedCleaningStatus(bedId: string, action: 'request_cleaning' | 'start_cleaning' | 'complete_cleaning', staffId: string) {
    return db.transaction(async (trx) => {
      const bed = await trx('beds').where({ id: bedId }).forUpdate().first();
      if (!bed) throw new Error('Bed not found');

      const now = new Date().toISOString();
      let nextStatus = bed.status;

      if (action === 'request_cleaning') {
        nextStatus = 'needs_cleaning';
        await trx('beds').where({ id: bedId }).update({
          status: nextStatus,
          cleaning_requested_at: now,
          version: trx.raw('version + 1'),
          updated_at: now,
        });
      } else if (action === 'start_cleaning') {
        nextStatus = 'cleaning';
        await trx('beds').where({ id: bedId }).update({
          status: nextStatus,
          cleaning_assigned_to: staffId,
          version: trx.raw('version + 1'),
          updated_at: now,
        });
      } else if (action === 'complete_cleaning') {
        nextStatus = 'available';
        await trx('beds').where({ id: bedId }).update({
          status: nextStatus,
          cleaning_assigned_to: null,
          cleaning_requested_at: null,
          version: trx.raw('version + 1'),
          updated_at: now,
        });
      }

      await recordAuditLog({ userId: staffId, tableName: 'beds', recordId: bedId, action: 'update' }, trx);
      return trx('beds').where({ id: bedId }).first();
    });
  },

  // --------------------------------------------------------------------------
  // 5. Normalized Clinical Charting (Vitals, Nursing, Doctor Progress Notes)
  // --------------------------------------------------------------------------
  async addVitalsObservation(admissionId: string, input: VitalsObservationInput, actorId: string) {
    const admission = await db('admissions').where({ id: admissionId }).first();
    if (!admission || admission.discharge_date) throw new AlreadyDischargedError();

    const staff = await db('staff').where({ id: actorId }).first();
    const observedAt = input.observed_at || new Date().toISOString();
    const news2Score = calculateNews2({
      respirationRate: input.vitals.respiratoryRate,
      spo2: input.vitals.spo2,
      onOxygen: false,
      temperatureC: input.vitals.temperatureC,
      systolicBp: input.vitals.bloodPressureSystolic,
      pulseBpm: input.vitals.pulseBpm,
      consciousness: 'alert',
    });

    const [record] = await db('vitals_observations')
      .insert({
        admission_id: admissionId,
        observed_at: observedAt,
        recorded_by: actorId,
        vitals: JSON.stringify(input.vitals),
        news2: JSON.stringify(news2Score),
        notes: input.notes || null,
      })
      .returning('*');

    // Backward-compatibility mirror for JSONB array
    const legacyEntry = {
      type: 'vitals',
      note: input.notes || 'Vitals charted',
      vitals: input.vitals,
      author_id: actorId,
      at: observedAt,
    };
    await db('admissions')
      .where({ id: admissionId })
      .update({
        chart_entries: db.raw('chart_entries || ?::jsonb', [JSON.stringify([legacyEntry])]),
        updated_at: db.fn.now(),
      });

    return { ...record, author_name: staff?.name || 'Staff' };
  },

  async addNursingNote(admissionId: string, input: NursingNoteInput, actorId: string) {
    const admission = await db('admissions').where({ id: admissionId }).first();
    if (!admission || admission.discharge_date) throw new AlreadyDischargedError();

    const staff = await db('staff').where({ id: actorId }).first();
    const [record] = await db('nursing_notes')
      .insert({
        admission_id: admissionId,
        recorded_by: actorId,
        category: input.category,
        note: input.note,
        pain_score: input.pain_score ?? null,
        fluid_intake_ml: input.fluid_intake_ml ?? null,
        fluid_output_ml: input.fluid_output_ml ?? null,
      })
      .returning('*');

    return { ...record, author_name: staff?.name || 'Staff' };
  },

  async addProgressNote(admissionId: string, input: ProgressNoteInput, doctorId: string) {
    const admission = await db('admissions').where({ id: admissionId }).first();
    if (!admission || admission.discharge_date) throw new AlreadyDischargedError();

    const staff = await db('staff').where({ id: doctorId }).first();
    const [record] = await db('progress_notes')
      .insert({
        admission_id: admissionId,
        recorded_by: doctorId,
        subjective: input.subjective ?? '',
        objective: input.objective ?? '',
        assessment: input.assessment,
        plan: input.plan,
        diet_orders: input.diet_orders || null,
        resuscitation_status: input.resuscitation_status || 'full_code',
      })
      .returning('*');

    // Legacy mirror
    const legacyEntry = {
      type: 'rounds',
      note: `Assessment: ${input.assessment}. Plan: ${input.plan}`,
      author_id: doctorId,
      at: new Date().toISOString(),
    };
    await db('admissions')
      .where({ id: admissionId })
      .update({
        chart_entries: db.raw('chart_entries || ?::jsonb', [JSON.stringify([legacyEntry])]),
        updated_at: db.fn.now(),
      });

    return { ...record, doctor_name: staff?.name || 'Doctor' };
  },

  async getAdmissionChartTimeline(admissionId: string) {
    const vitals = await db('vitals_observations')
      .join('staff', 'vitals_observations.recorded_by', 'staff.id')
      .select('vitals_observations.*', 'staff.name as author_name')
      .where({ admission_id: admissionId })
      .orderBy('observed_at', 'desc');

    const nursingNotes = await db('nursing_notes')
      .join('staff', 'nursing_notes.recorded_by', 'staff.id')
      .select('nursing_notes.*', 'staff.name as author_name')
      .where({ admission_id: admissionId })
      .orderBy('recorded_at', 'desc');

    const progressNotes = await db('progress_notes')
      .join('staff', 'progress_notes.recorded_by', 'staff.id')
      .select('progress_notes.*', 'staff.name as doctor_name')
      .where({ admission_id: admissionId })
      .orderBy('recorded_at', 'desc');

    const bedStays = await db('bed_stays')
      .join('departments', 'bed_stays.ward_id', 'departments.id')
      .join('beds', 'bed_stays.bed_id', 'beds.id')
      .select('bed_stays.*', 'departments.name as ward_name', 'beds.bed_id as bed_code')
      .where({ admission_id: admissionId })
      .orderBy('started_at', 'asc');

    return { vitals, nursingNotes, progressNotes, bedStays };
  },

  // --------------------------------------------------------------------------
  // 6. Inpatient Medication Orders & MAR
  // --------------------------------------------------------------------------
  async createInpatientMedOrder(admissionId: string, input: CreateInpatientMedOrderInput, doctorId: string) {
    const admission = await db('admissions').where({ id: admissionId }).first();
    if (!admission || admission.discharge_date) throw new AlreadyDischargedError();

    const [order] = await db('inpatient_medication_orders')
      .insert({
        admission_id: admissionId,
        item_id: input.item_id || null,
        drug_name: input.drug_name,
        dosage: input.dosage,
        route: input.route,
        frequency: input.frequency,
        schedule_times: JSON.stringify(input.schedule_times || ['08:00', '14:00', '20:00']),
        is_high_alert: Boolean(input.is_high_alert),
        is_prn: Boolean(input.is_prn),
        prn_max_doses_24h: input.prn_max_doses_24h || null,
        prescribed_by_id: doctorId,
        start_date: input.start_date || db.fn.now(),
        end_date: input.end_date || null,
        status: 'active',
      })
      .returning('*');

    return order;
  },

  async listInpatientMedOrders(admissionId: string) {
    return db('inpatient_medication_orders')
      .join('staff', 'inpatient_medication_orders.prescribed_by_id', 'staff.id')
      .select('inpatient_medication_orders.*', 'staff.name as prescribed_by_name')
      .where({ admission_id: admissionId })
      .orderBy('created_at', 'desc');
  },

  async recordMarAdministration(admissionId: string, input: AdministerMarDoseInput, nurseId: string) {
    const staff = await db('staff').where({ id: nurseId }).first();
    const now = new Date().toISOString();

    const [mar] = await db('mar_administrations')
      .insert({
        admission_id: admissionId,
        order_id: input.order_id,
        drug_name: input.dose_given || 'Medication Dose',
        scheduled_time: input.scheduled_time,
        status: input.status,
        administered_at: input.status === 'given' ? now : null,
        administered_by_id: nurseId,
        batch_number: input.batch_number || null,
        stock_location_id: input.stock_location_id || null,
        dose_given: input.dose_given || null,
        reason_held_or_refused: input.reason_held_or_refused || null,
        co_signed_by_id: input.co_signed_by_id || null,
      })
      .returning('*');

    return { ...mar, administered_by_name: staff?.name || 'Nurse' };
  },

  async listMarAdministrations(admissionId: string) {
    return db('mar_administrations')
      .leftJoin('staff as admin_staff', 'mar_administrations.administered_by_id', 'admin_staff.id')
      .leftJoin('staff as cosign_staff', 'mar_administrations.co_signed_by_id', 'cosign_staff.id')
      .select(
        'mar_administrations.*',
        'admin_staff.name as administered_by_name',
        'cosign_staff.name as co_signed_by_name'
      )
      .where({ admission_id: admissionId })
      .orderBy('scheduled_time', 'desc');
  },

  // --------------------------------------------------------------------------
  // 7. Discharge Clearance & Outcome
  // --------------------------------------------------------------------------
  async getDischargeClearance(admissionId: string): Promise<DischargeClearanceReport> {
    const admission = await db('admissions').where({ id: admissionId }).first();
    if (!admission) throw new Error('Admission not found');

    const blockingReasons: string[] = [];

    // Check pending lab orders
    const pendingLabs = await db('lab_orders')
      .where({ patient_id: admission.patient_id, status: 'ordered' })
      .count<{ count: string }>('id as count')
      .first();
    const pendingLabCount = Number(pendingLabs?.count || 0);
    if (pendingLabCount > 0) {
      blockingReasons.push(`${pendingLabCount} pending lab order(s) awaiting completion or cancellation`);
    }

    // Check unpaid bills
    const unpaidInvoices = await db('invoices')
      .where({ patient_id: admission.patient_id, status: 'unpaid' })
      .select('balance');
    const unsettledBalance = unpaidInvoices.reduce((acc, inv) => acc + Number(inv.balance || 0), 0);
    if (unsettledBalance > 0 && admission.payer_category === 'cash') {
      blockingReasons.push(`Outstanding cash balance of ETB ${unsettledBalance.toFixed(2)} requires settlement or waiver`);
    }

    const canDischarge = blockingReasons.length === 0;

    return {
      admission_id: admissionId,
      can_discharge: canDischarge,
      pending_critical_lab_count: 0,
      pending_lab_orders_count: pendingLabCount,
      undispensed_discharge_meds_count: 0,
      unsettled_balance: unsettledBalance,
      is_financial_cleared: unsettledBalance === 0 || admission.payer_category !== 'cash',
      nurse_checklist_completed: true,
      blocking_reasons: blockingReasons,
    };
  },

  async discharge(id: string, input: DischargeInput, actorId: string) {
    return db.transaction(async (trx) => {
      const admission = await trx('admissions').where({ id }).first();
      if (!admission) return undefined;
      if (admission.discharge_date) {
        throw new AlreadyDischargedError();
      }

      const now = new Date().toISOString();
      const nextStatus = input.discharge_type === 'death' ? 'deceased' : 'discharged';

      await trx('admissions')
        .where({ id })
        .update({
          discharge_date: now,
          admission_status: nextStatus,
          discharge_type: input.discharge_type,
          discharge_summary: input.discharge_summary,
          death_details: input.discharge_type === 'death' ? JSON.stringify(input.death_details || null) : null,
          version: trx.raw('version + 1'),
          updated_at: now,
        });

      // Close bed stay
      await trx('bed_stays')
        .where({ admission_id: id })
        .whereNull('ended_at')
        .update({ ended_at: now, updated_at: now });

      // Bed transitions to needs_cleaning (never straight to available)
      if (admission.bed_id) {
        await trx('beds')
          .where({ id: admission.bed_id })
          .update({
            status: 'needs_cleaning',
            cleaning_requested_at: now,
            version: trx.raw('version + 1'),
            updated_at: now,
          });
      }

      // If patient passed away, mark patient record as deceased
      if (input.discharge_type === 'death') {
        await trx('patients').where({ id: admission.patient_id }).update({
          is_active: false,
          updated_at: now,
        });
      }

      await recordAuditLog({ userId: actorId, tableName: 'admissions', recordId: id, action: 'update' }, trx);
      return getByIdWith(trx, id);
    });
  },

  // --------------------------------------------------------------------------
  // 8. SBAR Shift Handovers
  // --------------------------------------------------------------------------
  async createSbarHandover(input: {
    ward_id: string;
    shift_date: string;
    shift_type: 'morning' | 'afternoon' | 'night';
    situation: string;
    background: string;
    assessment: string;
    recommendation: string;
    flagged_patient_ids?: string[];
  }, staffId: string) {
    const staff = await db('staff').where({ id: staffId }).first();
    const [handover] = await db('ipd_handovers')
      .insert({
        ward_id: input.ward_id,
        shift_date: input.shift_date,
        shift_type: input.shift_type,
        handover_from_staff_id: staffId,
        situation: input.situation,
        background: input.background,
        assessment: input.assessment,
        recommendation: input.recommendation,
        flagged_patient_ids: JSON.stringify(input.flagged_patient_ids || []),
      })
      .returning('*');

    return { ...handover, handover_from_name: staff?.name || 'Staff' };
  },

  async acknowledgeSbarHandover(handoverId: string, staffId: string) {
    const staff = await db('staff').where({ id: staffId }).first();
    const now = new Date().toISOString();

    const [handover] = await db('ipd_handovers')
      .where({ id: handoverId })
      .update({
        handover_to_staff_id: staffId,
        acknowledged_at: now,
        updated_at: now,
      })
      .returning('*');

    return { ...handover, handover_to_name: staff?.name || 'Staff' };
  },

  async listWardHandovers(wardId: string) {
    return db('ipd_handovers')
      .leftJoin('staff as from_staff', 'ipd_handovers.handover_from_staff_id', 'from_staff.id')
      .leftJoin('staff as to_staff', 'ipd_handovers.handover_to_staff_id', 'to_staff.id')
      .select(
        'ipd_handovers.*',
        'from_staff.name as handover_from_name',
        'to_staff.name as handover_to_name'
      )
      .where({ ward_id: wardId })
      .orderBy('ipd_handovers.created_at', 'desc');
  },
};
