import type { Knex } from 'knex';
import type { Vitals, OpdStatus, ClosureGateStatus, EncounterAddendum } from '@hms/shared';
import { validateOpdTransition, calculateNews2 } from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CheckInInput {
  id?: string;
  patient_id: string;
  department_id?: string;
  payer_category?: string;
  insurance_policy_number?: string;
  insurance_pre_auth_code?: string;
  copay_amount_cents?: number;
  queue_priority?: 'routine' | 'urgent' | 'stat';
}

export interface TriageInput {
  vitals: Vitals;
  queue_priority?: 'routine' | 'urgent' | 'stat';
  news2_score?: number;
  news2_risk?: string;
}

export interface ConsultationInput {
  notes?: string;
  diagnosis_code?: string;
}

export class InvalidStateTransitionError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'InvalidStateTransitionError';
  }
}

export class ClosureGateBlockedError extends Error {
  public blockers: string[];
  constructor(blockers: string[]) {
    super(`Cannot close encounter: ${blockers.join('; ')}`);
    this.name = 'ClosureGateBlockedError';
    this.blockers = blockers;
  }
}

const QUEUE_COLUMNS = [
  'opd_visits.id',
  'opd_visits.visit_id',
  'opd_visits.token_number',
  'opd_visits.patient_id',
  'patients.mrn',
  'patients.full_name',
  'patients.sex as gender',
  'patients.date_of_birth',
  'patients.phone',
  'patients.allergies_list as allergies',
  'patients.allergy_status',
  'opd_visits.department_id',
  'opd_visits.status',
  'opd_visits.payer_category',
  'opd_visits.insurance_policy_number',
  'opd_visits.insurance_pre_auth_code',
  'opd_visits.copay_amount_cents',
  'opd_visits.queue_priority',
  'opd_visits.news2_score',
  'opd_visits.news2_risk',
  'opd_visits.vitals',
  'opd_visits.notes',
  'opd_visits.diagnosis_code',
  'opd_visits.consultation_addenda',
  'opd_visits.closure_notes',
  'opd_visits.created_by',
  'opd_visits.claimed_by',
  'opd_visits.claimed_at',
  'opd_visits.lock_leased_until',
  'opd_visits.version',
  'opd_visits.created_at',
  'opd_visits.updated_at',
];

function queueQuery(executor: Knex | Knex.Transaction = db) {
  return executor('opd_visits').join('patients', 'opd_visits.patient_id', 'patients.id');
}

async function getByIdWith(executor: Knex | Knex.Transaction, id: string) {
  return queueQuery(executor).select(QUEUE_COLUMNS).where('opd_visits.id', id).first();
}

export const opdVisitsService = {
  // Check for open encounters today to prevent duplicates
  async checkDuplicatePatientOpenToday(patientId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const existing = await db('opd_visits')
      .where({ patient_id: patientId, is_deleted: false })
      .whereRaw('created_at::date = ?::date', [today])
      .whereNotIn('status', ['completed', 'cancelled', 'no_show', 'left_without_being_seen'])
      .first();

    return existing || null;
  },

  async checkIn(input: CheckInInput, actorId: string) {
    return db.transaction(async (trx) => {
      const visitId = await generateNextDocumentId('OPD');

      // Generate daily token sequence: T-001, T-002...
      const today = new Date().toISOString().slice(0, 10);
      const countRes = await trx('opd_visits')
        .whereRaw('created_at::date = ?::date', [today])
        .count('id as count')
        .first();
      const dailySeq = Number(countRes?.count || 0) + 1;
      const tokenNumber = `T-${String(dailySeq).padStart(3, '0')}`;

      const [visit] = await trx('opd_visits')
        .insert({
          id: input.id,
          patient_id: input.patient_id,
          department_id: input.department_id,
          visit_id: visitId,
          token_number: tokenNumber,
          payer_category: input.payer_category || 'cash',
          insurance_policy_number: input.insurance_policy_number || null,
          insurance_pre_auth_code: input.insurance_pre_auth_code || null,
          copay_amount_cents: input.copay_amount_cents || 0,
          queue_priority: input.queue_priority || 'routine',
          status: 'waiting',
          created_by: actorId,
        })
        .returning('id');

      // Log transition event
      await trx('encounter_events').insert({
        encounter_id: visit.id,
        from_status: null,
        to_status: 'waiting',
        actor_id: actorId,
        notes: `Check-in with token ${tokenNumber}`,
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: visit.id, action: 'create' },
        trx,
      );

      return getByIdWith(trx, visit.id);
    });
  },

  async listQueue(status?: string, queueType?: 'triage' | 'doctor' | 'fulfillment' | 'archive') {
    const q = queueQuery().select(QUEUE_COLUMNS).where('opd_visits.is_deleted', false);

    if (status) {
      q.andWhere('opd_visits.status', status);
    } else if (queueType === 'triage') {
      q.whereIn('opd_visits.status', ['waiting', 'in_triage']);
    } else if (queueType === 'doctor') {
      q.whereIn('opd_visits.status', ['waiting_doctor', 'in_consultation']);
    } else if (queueType === 'fulfillment') {
      q.where('opd_visits.status', 'consultation_done');
    } else if (queueType === 'archive') {
      q.whereIn('opd_visits.status', ['completed', 'cancelled', 'no_show', 'left_without_being_seen']);
    }

    // Sort STAT and Urgent first, then arrival time
    return q
      .orderByRaw("CASE opd_visits.queue_priority WHEN 'stat' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END ASC")
      .orderBy('opd_visits.created_at', 'asc');
  },

  async getById(id: string) {
    return getByIdWith(db, id);
  },

  // -------------------------------------------------------------
  // State Machine Transitions & Actions
  // -------------------------------------------------------------

  async claim(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const visit = await trx('opd_visits').where({ id }).first();
      if (!visit) return undefined;

      // Set lock lease for 30 minutes
      const leaseExpiry = new Date(Date.now() + 30 * 60 * 1000);

      await trx('opd_visits')
        .where({ id })
        .update({
          claimed_by: actorId,
          claimed_at: trx.fn.now(),
          lock_leased_until: leaseExpiry,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async unclaim(id: string, actorId: string) {
    return db.transaction(async (trx) => {
      const visit = await trx('opd_visits').where({ id }).first();
      if (!visit) return undefined;

      await trx('opd_visits')
        .where({ id })
        .update({
          claimed_by: null,
          claimed_at: null,
          lock_leased_until: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async forceReleaseClaimLock(id: string, adminId: string) {
    return this.unclaim(id, adminId);
  },

  // Nurse Triage Flow
  async startTriage(id: string, actorId: string, role: string) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const validation = validateOpdTransition(current.status as OpdStatus, 'in_triage', role);
      if (!validation.allowed) throw new InvalidStateTransitionError(validation.reason!);

      await trx('opd_visits')
        .where({ id })
        .update({
          status: 'in_triage',
          claimed_by: actorId,
          claimed_at: trx.fn.now(),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: 'in_triage',
        actor_id: actorId,
      });

      return getByIdWith(trx, id);
    });
  },

  async completeTriage(id: string, input: TriageInput, actorId: string, role: string) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const validation = validateOpdTransition(current.status as OpdStatus, 'waiting_doctor', role);
      if (!validation.allowed) throw new InvalidStateTransitionError(validation.reason!);

      // Calculate NEWS2 if not provided
      const news2 = input.news2_score !== undefined
        ? { score: input.news2_score, riskLevel: input.news2_risk || 'low', suggestedPriority: input.queue_priority || 'routine' }
        : calculateNews2({
            respirationRate: input.vitals.respiratoryRate,
            spo2: input.vitals.spo2,
            systolicBp: input.vitals.bloodPressureSystolic,
            pulseBpm: input.vitals.pulseBpm,
            temperatureC: input.vitals.temperatureC,
          });

      const priority = input.queue_priority || news2.suggestedPriority;

      await trx('opd_visits')
        .where({ id })
        .update({
          vitals: JSON.stringify(input.vitals),
          queue_priority: priority,
          news2_score: news2.score,
          news2_risk: news2.riskLevel,
          status: 'waiting_doctor',
          claimed_by: null, // Release triage lock so doctor can claim
          claimed_at: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: 'waiting_doctor',
        actor_id: actorId,
        notes: `Triage complete (NEWS2: ${news2.score}, Priority: ${priority})`,
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  // Doctor Consultation Flow
  async startConsultation(id: string, actorId: string, role: string) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const validation = validateOpdTransition(current.status as OpdStatus, 'in_consultation', role);
      if (!validation.allowed) throw new InvalidStateTransitionError(validation.reason!);

      await trx('opd_visits')
        .where({ id })
        .update({
          status: 'in_consultation',
          claimed_by: actorId,
          claimed_at: trx.fn.now(),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: 'in_consultation',
        actor_id: actorId,
      });

      return getByIdWith(trx, id);
    });
  },

  async completeConsultation(id: string, input: ConsultationInput, actorId: string, role: string) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const validation = validateOpdTransition(current.status as OpdStatus, 'consultation_done', role);
      if (!validation.allowed) throw new InvalidStateTransitionError(validation.reason!);

      await trx('opd_visits')
        .where({ id })
        .update({
          notes: input.notes !== undefined ? input.notes : current.notes,
          diagnosis_code: input.diagnosis_code !== undefined ? input.diagnosis_code : current.diagnosis_code,
          status: 'consultation_done',
          claimed_by: null, // Released so fulfillment desk or reception can process
          claimed_at: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: 'consultation_done',
        actor_id: actorId,
        notes: `Consultation complete: Diagnosis ${input.diagnosis_code || 'N/A'}`,
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  // -------------------------------------------------------------
  // Closure Gates Verification & Visit Finalization
  // -------------------------------------------------------------

  async checkClosureGates(id: string): Promise<ClosureGateStatus> {
    const visit = await db('opd_visits').where({ id }).first();
    if (!visit) throw new Error('Encounter not found');

    const blockers: string[] = [];

    // 1. Check Lab Orders for this encounter
    const labOrders = await db('lab_orders').where({ visit_id: id, is_deleted: false });
    const pendingLabs = labOrders.filter((l) => !['verified', 'reviewed', 'rejected'].includes(l.status));
    if (pendingLabs.length > 0) {
      blockers.push(`${pendingLabs.length} pending lab test(s) not yet verified or reviewed`);
    }

    // Check unacknowledged criticals
    const unackCriticals = labOrders.filter((l) => l.flagged && l.status !== 'reviewed');
    if (unackCriticals.length > 0) {
      blockers.push(`${unackCriticals.length} critical lab result(s) require physician review`);
    }

    // 2. Check Prescriptions for this encounter
    const prescriptions = await db('prescriptions').where({ visit_id: id, is_deleted: false });
    const pendingRx = prescriptions.filter((p) => p.status === 'pending');
    if (pendingRx.length > 0) {
      blockers.push(`${pendingRx.length} pending prescription(s) not yet dispensed or cancelled`);
    }

    // 3. Check Billing Settlement for Cash Payers
    let isBillSettled = true;
    if (visit.payer_category === 'cash') {
      const invoices = await db('invoices')
        .where((q) => {
          q.where('encounter_id', id).orWhere('patient_id', visit.patient_id);
        });
      const unpaidInvoices = invoices.filter((i) => i.status !== 'paid');
      if (invoices.length === 0 || unpaidInvoices.length > 0) {
        isBillSettled = false;
        blockers.push('Invoice not yet settled / paid for cash patient');
      }
    }

    return {
      canClose: blockers.length === 0,
      blockers,
      pendingLabOrders: pendingLabs.length,
      unacknowledgedCriticals: unackCriticals.length,
      undispensedPrescriptions: pendingRx.length,
      isBillSettled,
    };
  },

  async closeEncounter(id: string, closureNotes: string | undefined, actorId: string, role: string) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      // Verify closure gates
      const gates = await this.checkClosureGates(id);
      if (!gates.canClose) {
        throw new ClosureGateBlockedError(gates.blockers);
      }

      await trx('opd_visits')
        .where({ id })
        .update({
          status: 'completed',
          closure_notes: closureNotes || null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: 'completed',
        actor_id: actorId,
        notes: closureNotes || 'Encounter closed and all gates met',
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  async exitEncounter(
    id: string,
    exitStatus: 'cancelled' | 'no_show' | 'left_without_being_seen',
    reason: string,
    actorId: string,
    role: string,
  ) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const validation = validateOpdTransition(current.status as OpdStatus, exitStatus, role);
      if (!validation.allowed) throw new InvalidStateTransitionError(validation.reason!);

      await trx('opd_visits')
        .where({ id })
        .update({
          status: exitStatus,
          closure_notes: reason,
          claimed_by: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await trx('encounter_events').insert({
        encounter_id: id,
        from_status: current.status,
        to_status: exitStatus,
        actor_id: actorId,
        notes: reason,
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  // -------------------------------------------------------------
  // Addenda for Closed Encounters
  // -------------------------------------------------------------

  async addConsultationAddendum(
    id: string,
    note: string,
    authorId: string,
    authorName: string,
    authorRole: string,
  ) {
    return db.transaction(async (trx) => {
      const current = await trx('opd_visits').where({ id }).first();
      if (!current) return undefined;

      const existingAddenda: EncounterAddendum[] = current.consultation_addenda
        ? (typeof current.consultation_addenda === 'string' ? JSON.parse(current.consultation_addenda) : current.consultation_addenda)
        : [];

      const newAddendum: EncounterAddendum = {
        id: `ADD-${Date.now()}`,
        author_id: authorId,
        author_name: authorName,
        author_role: authorRole,
        note,
        timestamp: new Date().toISOString(),
      };

      existingAddenda.push(newAddendum);

      await trx('opd_visits')
        .where({ id })
        .update({
          consultation_addenda: JSON.stringify(existingAddenda),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: authorId, tableName: 'opd_visits', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  // Legacy compat aliases
  async updateVitals(id: string, vitals: Vitals, actorId: string) {
    return this.completeTriage(id, { vitals }, actorId, 'Nurse');
  },

  async updateConsultation(id: string, input: ConsultationInput, actorId: string) {
    return this.completeConsultation(id, input, actorId, 'Doctor');
  },
};
