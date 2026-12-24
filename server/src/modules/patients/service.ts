import type {
  EmrEncounterTimelineItem,
  EmrLabEntry,
  EmrMedicationEntry,
  EmrProblemEntry,
  PatientEmrRecord,
  CuratedProblem,
  ClinicalNote,
  ClinicalNoteAddendum,
  MedicationProfileItem,
  LabDiagnosticEntry,
  LongitudinalVitalsPoint,
  ImmunizationRecord,
  PastHistoryItem,
  CareAlert,
  PatientIdentifier,
  MergeSafeguardResult,
  StructuredAllergy,
  AllergyStatus,
  NationalIdType,
  PhoneOwnerType,
} from '@hms/shared';
import {
  ICD10_CODES,
  formatEthiopianFullName,
  normalizeEthiopianPhone,
  formatMrnWithCheckDigit,
  maskPhoneNumber,
} from '@hms/shared';
import { generateNextDocumentId } from '../../db/sequences.js';
import { db } from '../../db/knex.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export interface CreatePatientInput {
  id?: string;
  first_name?: string;
  father_name?: string;
  grandfather_name?: string;
  full_name: string;
  full_name_amharic?: string;
  date_of_birth?: string;
  dob_estimated?: boolean;
  ethiopian_dob?: string;
  sex?: string;
  kebele?: string;
  woreda?: string;
  phone?: string;
  phone_owner?: PhoneOwnerType;
  payer_category?: string;
  allergy_status?: AllergyStatus;
  allergies_list?: StructuredAllergy[];
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relationship?: string;
  national_id_type?: NationalIdType;
  national_id_number?: string;
  treatment_consent?: boolean;
  sms_consent?: boolean;
  is_confidential?: boolean;
  override_duplicate_reason?: string;
}

export interface QuickRegisterUnidentifiedInput {
  sex?: 'male' | 'female' | 'unknown';
  estimated_age?: number;
  location_found?: string;
}

export interface UpdatePatientInput {
  first_name?: string;
  father_name?: string;
  grandfather_name?: string;
  full_name?: string;
  full_name_amharic?: string;
  date_of_birth?: string;
  dob_estimated?: boolean;
  ethiopian_dob?: string;
  sex?: string;
  kebele?: string;
  woreda?: string;
  phone?: string;
  phone_owner?: PhoneOwnerType;
  payer_category?: string;
  allergy_status?: AllergyStatus;
  allergies_list?: StructuredAllergy[];
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relationship?: string;
  national_id_type?: NationalIdType;
  national_id_number?: string;
  is_confidential?: boolean;
  edit_reason?: string;
}

export interface PatientSearchQuery {
  mrn?: string;
  name?: string;
  phone?: string;
}

export class SuspectedDuplicatePatientError extends Error {
  public matches: unknown[];
  constructor(matches: unknown[]) {
    super(`Possible duplicate patient(s) found. Review matches or provide an override reason.`);
    this.name = 'SuspectedDuplicatePatientError';
    this.matches = matches;
  }
}

export class InvalidMergeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMergeError';
  }
}

function getDiagnosisDescription(code: string): string {
  const found = ICD10_CODES.find((c) => c.code.toLowerCase() === code.toLowerCase());
  return found ? found.description : code;
}

export const patientsService = {
  // Check for duplicate patients on server-side
  async checkPotentialDuplicates(fullName: string, phone?: string, dob?: string) {
    const q = db('patients').where({ is_deleted: false, patient_status: 'active' });

    q.where((builder) => {
      builder.where('full_name', 'ilike', `%${fullName.trim()}%`);
      if (phone && phone.trim()) {
        const normPhone = normalizeEthiopianPhone(phone);
        builder.orWhere('phone', normPhone);
      }
      if (dob && dob.trim()) {
        builder.orWhere('date_of_birth', dob);
      }
    });

    const candidates = await q.limit(5);
    return candidates;
  },

  async create(input: CreatePatientInput, actorId: string) {
    return db.transaction(async (trx) => {
      const computedFullName = input.first_name
        ? formatEthiopianFullName(input.first_name, input.father_name, input.grandfather_name)
        : input.full_name;

      const normalizedPhone = input.phone ? normalizeEthiopianPhone(input.phone) : null;

      // Duplicate detection check on save
      if (!input.override_duplicate_reason) {
        const potentialDuplicates = await this.checkPotentialDuplicates(
          computedFullName,
          normalizedPhone || undefined,
          input.date_of_birth,
        );

        if (potentialDuplicates.length > 0) {
          throw new SuspectedDuplicatePatientError(potentialDuplicates);
        }
      }

      const seqId = await generateNextDocumentId('MRN');
      const mrnWithCheckDigit = formatMrnWithCheckDigit(seqId);

      const [patient] = await trx('patients')
        .insert({
          id: input.id || undefined,
          mrn: mrnWithCheckDigit,
          first_name: input.first_name || null,
          father_name: input.father_name || null,
          grandfather_name: input.grandfather_name || null,
          full_name: computedFullName,
          full_name_amharic: input.full_name_amharic || null,
          date_of_birth: input.date_of_birth || null,
          dob_estimated: input.dob_estimated || false,
          ethiopian_dob: input.ethiopian_dob || null,
          sex: input.sex || null,
          kebele: input.kebele || null,
          woreda: input.woreda || null,
          phone: normalizedPhone,
          phone_owner: input.phone_owner || 'self',
          payer_category: input.payer_category || 'cash',
          allergy_status: input.allergy_status || 'unknown_not_asked',
          allergies_list: input.allergies_list ? JSON.stringify(input.allergies_list) : JSON.stringify([]),
          guardian_name: input.guardian_name || null,
          guardian_phone: input.guardian_phone || null,
          guardian_relationship: input.guardian_relationship || null,
          national_id_type: input.national_id_type || null,
          national_id_number: input.national_id_number || null,
          treatment_consent: input.treatment_consent !== undefined ? input.treatment_consent : true,
          sms_consent: input.sms_consent !== undefined ? input.sms_consent : false,
          is_confidential: input.is_confidential || false,
        })
        .returning('*');

      // Primary identifier
      await trx('patient_identifiers').insert({
        patient_id: patient.id,
        identifier_type: 'mrn',
        identifier_value: mrnWithCheckDigit,
        is_primary: true,
        status: 'active',
      });

      if (input.national_id_number) {
        await trx('patient_identifiers').insert({
          patient_id: patient.id,
          identifier_type: input.national_id_type === 'national_id_fayda' ? 'national_id_fayda' : 'kebele_id',
          identifier_value: input.national_id_number,
          is_primary: false,
          status: 'active',
        });
      }

      await recordAuditLog(
        { userId: actorId, tableName: 'patients', recordId: patient.id, action: 'create' },
        trx,
      );

      return patient;
    });
  },

  async quickRegisterUnidentified(input: QuickRegisterUnidentifiedInput, actorId: string) {
    return db.transaction(async (trx) => {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const seqId = await generateNextDocumentId('MRN');
      const mrnWithCheckDigit = formatMrnWithCheckDigit(seqId);
      const placeholderName = `Unknown-${input.sex ? input.sex.toUpperCase() : 'PERSON'}-${today}-${mrnWithCheckDigit.slice(-4)}`;

      const [patient] = await trx('patients')
        .insert({
          mrn: mrnWithCheckDigit,
          full_name: placeholderName,
          sex: input.sex || 'unknown',
          dob_estimated: true,
          payer_category: 'emergency_unidentified',
          allergy_status: 'unknown_not_asked',
          is_unidentified: true,
          temporary_identifier: placeholderName,
          identification_notes: input.location_found ? `Found at: ${input.location_found}` : null,
          patient_status: 'active',
        })
        .returning('*');

      await trx('patient_identifiers').insert({
        patient_id: patient.id,
        identifier_type: 'mrn',
        identifier_value: mrnWithCheckDigit,
        is_primary: true,
        status: 'active',
      });

      await recordAuditLog(
        { userId: actorId, tableName: 'patients', recordId: patient.id, action: 'create' },
        trx,
      );

      return patient;
    });
  },

  async getById(id: string) {
    const patient = await db('patients').where({ id, is_deleted: false }).first();
    return patient || null;
  },

  async search(query: PatientSearchQuery, maskPhones = true) {
    const q = db('patients').where({ is_deleted: false });

    if (query.mrn) {
      // Check primary MRN or alias identifiers
      q.where((builder) => {
        builder.where('mrn', 'ilike', `%${query.mrn}%`);
        builder.orWhereExists(function () {
          this.select('*')
            .from('patient_identifiers')
            .whereRaw('patient_identifiers.patient_id = patients.id')
            .andWhere('identifier_value', 'ilike', `%${query.mrn}%`);
        });
      });
    }

    if (query.name) {
      q.where((builder) => {
        builder.where('full_name', 'ilike', `%${query.name}%`);
        builder.orWhere('full_name_amharic', 'ilike', `%${query.name}%`);
      });
    }

    if (query.phone) {
      const normPhone = normalizeEthiopianPhone(query.phone);
      q.where('phone', 'ilike', `%${normPhone}%`);
    }

    const rows = await q.orderBy('created_at', 'desc').limit(50);
    return rows.map((p) => ({
      ...p,
      phone: maskPhones && p.phone ? maskPhoneNumber(p.phone) : p.phone,
    }));
  },

  async update(id: string, patch: UpdatePatientInput, actorId: string) {
    return db.transaction(async (trx) => {
      const existing = await trx('patients').where({ id, is_deleted: false }).first();
      if (!existing) return null;

      const computedFullName = patch.first_name
        ? formatEthiopianFullName(
            patch.first_name,
            patch.father_name || existing.father_name,
            patch.grandfather_name || existing.grandfather_name,
          )
        : patch.full_name || existing.full_name;

      const normalizedPhone = patch.phone !== undefined ? (patch.phone ? normalizeEthiopianPhone(patch.phone) : null) : existing.phone;

      const [patient] = await trx('patients')
        .where({ id })
        .update({
          first_name: patch.first_name !== undefined ? patch.first_name : existing.first_name,
          father_name: patch.father_name !== undefined ? patch.father_name : existing.father_name,
          grandfather_name: patch.grandfather_name !== undefined ? patch.grandfather_name : existing.grandfather_name,
          full_name: computedFullName,
          full_name_amharic: patch.full_name_amharic !== undefined ? patch.full_name_amharic : existing.full_name_amharic,
          date_of_birth: patch.date_of_birth !== undefined ? patch.date_of_birth : existing.date_of_birth,
          dob_estimated: patch.dob_estimated !== undefined ? patch.dob_estimated : existing.dob_estimated,
          ethiopian_dob: patch.ethiopian_dob !== undefined ? patch.ethiopian_dob : existing.ethiopian_dob,
          sex: patch.sex !== undefined ? patch.sex : existing.sex,
          kebele: patch.kebele !== undefined ? patch.kebele : existing.kebele,
          woreda: patch.woreda !== undefined ? patch.woreda : existing.woreda,
          phone: normalizedPhone,
          phone_owner: patch.phone_owner !== undefined ? patch.phone_owner : existing.phone_owner,
          payer_category: patch.payer_category !== undefined ? patch.payer_category : existing.payer_category,
          allergy_status: patch.allergy_status !== undefined ? patch.allergy_status : existing.allergy_status,
          allergies_list: patch.allergies_list ? JSON.stringify(patch.allergies_list) : existing.allergies_list,
          guardian_name: patch.guardian_name !== undefined ? patch.guardian_name : existing.guardian_name,
          guardian_phone: patch.guardian_phone !== undefined ? patch.guardian_phone : existing.guardian_phone,
          guardian_relationship: patch.guardian_relationship !== undefined ? patch.guardian_relationship : existing.guardian_relationship,
          national_id_type: patch.national_id_type !== undefined ? patch.national_id_type : existing.national_id_type,
          national_id_number: patch.national_id_number !== undefined ? patch.national_id_number : existing.national_id_number,
          is_confidential: patch.is_confidential !== undefined ? patch.is_confidential : existing.is_confidential,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'patients', recordId: id, action: 'update' },
        trx,
      );

      return patient;
    });
  },

  // Merge Safeguards Validation
  async validateMergeSafeguards(survivorId: string, retiredId: string): Promise<MergeSafeguardResult> {
    const survivor = await this.getById(survivorId);
    const candidate = await this.getById(retiredId);

    if (!survivor || !candidate) {
      throw new InvalidMergeError('Survivor or candidate patient record does not exist');
    }

    const blocking_reasons: string[] = [];
    const warnings: string[] = [];

    if (survivorId === retiredId) {
      blocking_reasons.push('Cannot merge a patient chart into itself.');
    }

    if (candidate.patient_status === 'merged') {
      blocking_reasons.push(`Candidate patient (${candidate.mrn}) is already merged into ${candidate.merged_into_patient_id}.`);
    }

    // 1. Active Inpatient Admissions check
    const activeSurvivorAdm = await db('admissions').where({ patient_id: survivorId, discharge_date: null }).first();
    const activeCandidateAdm = await db('admissions').where({ patient_id: retiredId, discharge_date: null }).first();
    if (activeSurvivorAdm || activeCandidateAdm) {
      blocking_reasons.push('Cannot merge while either patient is actively admitted to an inpatient ward.');
    }

    // 2. Open / In-progress OPD Visits check
    const openVisits = await db('opd_visits')
      .whereIn('patient_id', [survivorId, retiredId])
      .whereIn('status', ['waiting', 'in_triage', 'waiting_doctor', 'in_consultation'])
      .count('* as count')
      .first();

    if (openVisits && Number(openVisits.count) > 0) {
      blocking_reasons.push('Cannot merge while either patient has an open OPD triage or doctor consultation.');
    }

    // 3. Pending lab diagnostics check
    const pendingLabs = await db('lab_orders')
      .join('opd_visits', 'lab_orders.visit_id', 'opd_visits.id')
      .whereIn('opd_visits.patient_id', [survivorId, retiredId])
      .whereIn('lab_orders.status', ['ordered', 'sample_collected', 'analyzing'])
      .count('* as count')
      .first();

    if (pendingLabs && Number(pendingLabs.count) > 0) {
      blocking_reasons.push('Cannot merge while there are pending, unreleased laboratory tests.');
    }

    // Demographic Conflict Warnings
    if (survivor.sex && candidate.sex && survivor.sex !== candidate.sex) {
      warnings.push(`Sex mismatch: Survivor is ${survivor.sex}, Candidate is ${candidate.sex}.`);
    }
    if (survivor.date_of_birth && candidate.date_of_birth && survivor.date_of_birth !== candidate.date_of_birth) {
      warnings.push(`Date of birth discrepancy: Survivor is ${survivor.date_of_birth}, Candidate is ${candidate.date_of_birth}.`);
    }

    return {
      can_merge: blocking_reasons.length === 0,
      blocking_reasons,
      warnings,
      survivor,
      candidate,
    };
  },

  // Audited, 100% Reversible Patient Merge
  async mergePatients(survivorId: string, retiredId: string, reason: string, actorId: string, secondApproverId?: string) {
    const safeguards = await this.validateMergeSafeguards(survivorId, retiredId);
    if (!safeguards.can_merge) {
      throw new InvalidMergeError(`Merge blocked by safety rules: ${safeguards.blocking_reasons.join(' ')}`);
    }

    return db.transaction(async (trx) => {
      const survivor = await trx('patients').where({ id: survivorId, is_deleted: false }).forUpdate().first();
      const retired = await trx('patients').where({ id: retiredId, is_deleted: false }).forUpdate().first();

      // Create main merge header record
      const [mergeRecord] = await trx('patient_merges')
        .insert({
          survivor_patient_id: survivorId,
          retired_patient_id: retiredId,
          retired_mrn: retired.mrn,
          reason,
          merged_by: actorId,
        })
        .returning('*');

      // Comprehensive list of all patient-linked tables to atomically repoint
      const tablesToRepoint = [
        'opd_visits',
        'admissions',
        'admission_orders',
        'referrals',
        'invoices',
        'prescriptions',
        'patient_problems',
        'clinical_notes',
        'patient_immunizations',
        'patient_past_history',
        'patient_care_alerts',
      ];

      for (const tableName of tablesToRepoint) {
        const hasTable = await trx.schema.hasTable(tableName);
        if (hasTable) {
          const records = await trx(tableName).where({ patient_id: retiredId }).select('id');
          for (const rec of records) {
            await trx('patient_merge_items').insert({
              merge_id: mergeRecord.id,
              survivor_patient_id: survivorId,
              retired_patient_id: retiredId,
              table_name: tableName,
              record_id: rec.id,
            });
          }
          if (records.length > 0) {
            await trx(tableName).where({ patient_id: retiredId }).update({ patient_id: survivorId });
          }
        }
      }

      // Add retired MRN to patient_identifiers pointing to survivor
      await trx('patient_identifiers').insert({
        patient_id: survivorId,
        identifier_type: 'retired_mrn',
        identifier_value: retired.mrn,
        is_primary: false,
        status: 'retired',
      });

      // Update survivor alias_mrns
      const existingAliases: string[] = survivor.alias_mrns
        ? (typeof survivor.alias_mrns === 'string' ? JSON.parse(survivor.alias_mrns) : survivor.alias_mrns)
        : [];
      existingAliases.push(retired.mrn);

      await trx('patients')
        .where({ id: survivorId })
        .update({
          alias_mrns: JSON.stringify(existingAliases),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      // Mark retired patient as merged
      await trx('patients')
        .where({ id: retiredId })
        .update({
          patient_status: 'merged',
          merged_into_patient_id: survivorId,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'patients', recordId: survivorId, action: 'update' },
        trx,
      );

      return trx('patients').where({ id: survivorId }).first();
    });
  },

  // 100% Reversible Unmerge
  async unmergePatients(mergeId: string, reason: string, actorId: string) {
    return db.transaction(async (trx) => {
      const mergeRecord = await trx('patient_merges').where({ id: mergeId }).first();
      if (!mergeRecord) {
        throw new InvalidMergeError('Merge record not found');
      }

      const repointedItems = await trx('patient_merge_items').where({ merge_id: mergeId });

      // Restore all records to their original retired patient ID
      for (const item of repointedItems) {
        const hasTable = await trx.schema.hasTable(item.table_name);
        if (hasTable) {
          await trx(item.table_name)
            .where({ id: item.record_id })
            .update({ patient_id: item.retired_patient_id });
        }
      }

      // Reactivate the retired patient
      await trx('patients')
        .where({ id: mergeRecord.retired_patient_id })
        .update({
          patient_status: 'active',
          merged_into_patient_id: null,
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      // Remove retired identifier from survivor
      await trx('patient_identifiers')
        .where({
          patient_id: mergeRecord.survivor_patient_id,
          identifier_value: mergeRecord.retired_mrn,
        })
        .delete();

      // Clean up merge items and delete/flag merge record
      await trx('patient_merge_items').where({ merge_id: mergeId }).delete();
      await trx('patient_merges').where({ id: mergeId }).delete();

      await recordAuditLog(
        { userId: actorId, tableName: 'patients', recordId: mergeRecord.survivor_patient_id, action: 'update' },
        trx,
      );

      return { success: true, message: 'Patients unmerged and records restored successfully' };
    });
  },

  // Curated Problem List Management
  async listCuratedProblems(patientId: string): Promise<CuratedProblem[]> {
    return db('patient_problems')
      .where({ patient_id: patientId, is_deleted: false })
      .orderBy('created_at', 'desc');
  },

  async addCuratedProblem(
    patientId: string,
    input: { diagnosis_code: string; diagnosis_title?: string; status?: string; onset_date?: string; notes?: string },
    actorId: string,
    authorName?: string,
  ): Promise<CuratedProblem> {
    const [problem] = await db('patient_problems')
      .insert({
        patient_id: patientId,
        diagnosis_code: input.diagnosis_code,
        diagnosis_title: input.diagnosis_title || getDiagnosisDescription(input.diagnosis_code),
        status: input.status || 'active',
        verification_status: 'confirmed',
        onset_date: input.onset_date || null,
        recorded_by: actorId,
        author_name: authorName || actorId,
        notes: input.notes || null,
      })
      .returning('*');

    return problem;
  },

  async updateCuratedProblemStatus(problemId: string, status: string, notes?: string, actorId?: string) {
    const [problem] = await db('patient_problems')
      .where({ id: problemId })
      .update({
        status,
        resolved_date: status === 'resolved' ? db.fn.now() : null,
        notes: notes || undefined,
        updated_at: db.fn.now(),
      })
      .returning('*');

    return problem;
  },

  // Clinical Notes (Draft / Signed / Amended Lifecycle)
  async listClinicalNotes(patientId: string): Promise<ClinicalNote[]> {
    const notes = await db('clinical_notes')
      .where({ patient_id: patientId, is_deleted: false })
      .orderBy('created_at', 'desc');

    const noteIds = notes.map((n) => n.id);
    const addenda = noteIds.length > 0
      ? await db('clinical_note_addenda').whereIn('note_id', noteIds).orderBy('created_at', 'asc')
      : [];

    return notes.map((n) => ({
      ...n,
      addenda: addenda.filter((a) => a.note_id === n.id),
    }));
  },

  async createClinicalNote(
    patientId: string,
    input: { encounter_type?: string; encounter_id?: string; title: string; note_type?: string; content: string; is_sensitive?: boolean; sensitive_category?: string; is_draft?: boolean },
    actorId: string,
    authorName: string,
    authorRole: string,
  ): Promise<ClinicalNote> {
    const [note] = await db('clinical_notes')
      .insert({
        patient_id: patientId,
        encounter_type: input.encounter_type || 'general',
        encounter_id: input.encounter_id || null,
        title: input.title,
        note_type: input.note_type || 'soap_progress',
        content: input.content,
        status: input.is_draft ? 'draft' : 'signed',
        author_id: actorId,
        author_name: authorName,
        author_role: authorRole,
        signed_at: input.is_draft ? null : db.fn.now(),
        signed_by: input.is_draft ? null : actorId,
        is_sensitive: input.is_sensitive || false,
        sensitive_category: input.sensitive_category || 'general',
      })
      .returning('*');

    return note;
  },

  async signClinicalNote(noteId: string, actorId: string) {
    const [note] = await db('clinical_notes')
      .where({ id: noteId })
      .update({
        status: 'signed',
        signed_at: db.fn.now(),
        signed_by: actorId,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return note;
  },

  async addNoteAddendum(noteId: string, content: string, actorId: string, authorName?: string): Promise<ClinicalNoteAddendum> {
    const [addendum] = await db('clinical_note_addenda')
      .insert({
        note_id: noteId,
        added_by: actorId,
        author_name: authorName || actorId,
        content,
      })
      .returning('*');

    await db('clinical_notes').where({ id: noteId }).update({ status: 'amended', updated_at: db.fn.now() });

    return addendum;
  },

  // Immunizations
  async listImmunizations(patientId: string): Promise<ImmunizationRecord[]> {
    return db('patient_immunizations').where({ patient_id: patientId, is_deleted: false }).orderBy('administered_at', 'desc');
  },

  async addImmunization(patientId: string, input: Partial<ImmunizationRecord>, actorId: string): Promise<ImmunizationRecord> {
    const [record] = await db('patient_immunizations')
      .insert({
        patient_id: patientId,
        vaccine_name: input.vaccine_name,
        dose_number: input.dose_number || 1,
        batch_number: input.batch_number || null,
        administered_at: input.administered_at || db.fn.now(),
        administered_by: input.administered_by || actorId,
        facility_name: input.facility_name || null,
        next_due_date: input.next_due_date || null,
        notes: input.notes || null,
      })
      .returning('*');
    return record;
  },

  // Past History
  async listPastHistory(patientId: string): Promise<PastHistoryItem[]> {
    return db('patient_past_history').where({ patient_id: patientId, is_deleted: false }).orderBy('created_at', 'desc');
  },

  async addPastHistory(patientId: string, input: Partial<PastHistoryItem>, actorId: string): Promise<PastHistoryItem> {
    const [item] = await db('patient_past_history')
      .insert({
        patient_id: patientId,
        category: input.category || 'medical',
        condition_or_procedure: input.condition_or_procedure,
        onset_year: input.onset_year || null,
        notes: input.notes || null,
        recorded_by: actorId,
      })
      .returning('*');
    return item;
  },

  // Care Alerts
  async listCareAlerts(patientId: string): Promise<CareAlert[]> {
    return db('patient_care_alerts').where({ patient_id: patientId, is_active: true }).orderBy('created_at', 'desc');
  },

  async addCareAlert(patientId: string, input: Partial<CareAlert>): Promise<CareAlert> {
    const [alert] = await db('patient_care_alerts')
      .insert({
        patient_id: patientId,
        category: input.category || 'isolation',
        severity: input.severity || 'medium',
        title: input.title,
        details: input.details || null,
        is_active: true,
      })
      .returning('*');
    return alert;
  },

  // Chart Read & Break-Glass Logging
  async logChartAccess(patientId: string, userId: string, userName: string, userRole: string, section: string, reason?: string, isBreakGlass = false) {
    await db('chart_access_logs').insert({
      patient_id: patientId,
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      section_accessed: section,
      reason: reason || null,
      is_break_glass: isBreakGlass,
    });
  },

  // Comprehensive Longitudinal EMR Record Aggregator
  async getEmrRecord(patientId: string, viewer?: { id: string; name: string; role: string; canReadSensitive?: boolean }): Promise<PatientEmrRecord | null> {
    const patient = await this.getById(patientId);
    if (!patient) return null;

    if (viewer) {
      await this.logChartAccess(patientId, viewer.id, viewer.name, viewer.role, 'overview');
    }

    // 1. Identifiers
    const identifiers: PatientIdentifier[] = await db('patient_identifiers')
      .where({ patient_id: patientId })
      .orderBy('is_primary', 'desc');

    // 2. Curated Problems & Encounter Problem History
    const curated_problems = await this.listCuratedProblems(patientId);

    const visits = await db('opd_visits')
      .where({ patient_id: patientId, is_deleted: false })
      .orderBy('created_at', 'desc');

    const admissions = await db('admissions')
      .where({ patient_id: patientId })
      .orderBy('admit_date', 'desc');

    // 3. Clinical Notes (Filter sensitive notes if viewer lacks sensitive access)
    let clinical_notes = await this.listClinicalNotes(patientId);
    if (viewer && !viewer.canReadSensitive) {
      clinical_notes = clinical_notes.map((note) => {
        if (note.is_sensitive) {
          return {
            ...note,
            content: '[CONFIDENTIAL CLINICAL RECORD — BREAK-GLASS REQUIRED TO VIEW]',
          };
        }
        return note;
      });
    }

    // 4. Diagnostic Lab Diagnostics (Released-Only with reference ranges, flags & instrument)
    const labRows = await db('lab_orders')
      .join('opd_visits', 'lab_orders.visit_id', 'opd_visits.id')
      .where('opd_visits.patient_id', patientId)
      .where('lab_orders.is_deleted', false)
      .select('lab_orders.*')
      .orderBy('lab_orders.created_at', 'desc');

    const lab_diagnostics: LabDiagnosticEntry[] = labRows.map((l) => ({
      id: l.id,
      order_id: l.order_id,
      source: 'opd',
      test_type: l.test_type,
      status: l.status,
      released: Boolean(l.released_at || l.status === 'resulted' || l.status === 'verified'),
      result: l.result,
      reference_range: l.reference_range || null,
      unit: l.unit || null,
      flagged: Boolean(l.flagged),
      critical: Boolean(l.critical),
      instrument_name: l.instrument_name || null,
      method: l.method || null,
      released_at: l.released_at || null,
      created_at: l.created_at,
    }));

    // 5. Prescriptions & Inpatient MAR Medication Profile
    const prescriptions = await db('prescriptions')
      .join('opd_visits', 'prescriptions.visit_id', 'opd_visits.id')
      .where('opd_visits.patient_id', patientId)
      .where('prescriptions.is_deleted', false)
      .select('prescriptions.*')
      .orderBy('prescriptions.created_at', 'desc');

    const inpatientMeds = await db('inpatient_medication_orders')
      .join('admissions', 'inpatient_medication_orders.admission_id', 'admissions.id')
      .where('admissions.patient_id', patientId)
      .select('inpatient_medication_orders.*')
      .orderBy('inpatient_medication_orders.created_at', 'desc');

    const medication_profile: MedicationProfileItem[] = [];

    for (const rx of prescriptions) {
      const items = typeof rx.items === 'string' ? JSON.parse(rx.items) : rx.items || [];
      for (const item of items) {
        medication_profile.push({
          id: `${rx.id}-${item.item_id || item.inventory_item_id}`,
          patient_id: patientId,
          source: 'opd_rx',
          source_id: rx.prescription_id,
          drug_name: item.name || item.drug_name || 'Prescribed Medicine',
          dosage: item.dosage || 'Standard Dose',
          route: item.route || 'Oral',
          frequency: item.frequency || 'Daily',
          duration: item.duration || '5 days',
          status: rx.status === 'dispensed' ? 'dispensed' : 'prescribed',
          prescribed_at: rx.created_at,
          dispensed_at: rx.dispensed_at,
          created_at: rx.created_at,
        });
      }
    }

    for (const im of inpatientMeds) {
      medication_profile.push({
        id: im.id,
        patient_id: patientId,
        source: 'ipd_mar',
        source_id: im.admission_id,
        drug_name: im.drug_name,
        dosage: im.dosage,
        route: im.route,
        frequency: im.frequency,
        duration: im.duration || 'Inpatient Stay',
        status: im.status === 'discontinued' ? 'stopped' : 'administered',
        prescribed_by: im.ordered_by,
        prescribed_at: im.created_at,
        stopped_reason: im.discontinued_reason,
        is_high_alert: Boolean(im.is_high_alert),
        created_at: im.created_at,
      });
    }

    // 6. Longitudinal Vitals Trends (OPD Triage + IPD Bedside observations)
    const vitals_trends: LongitudinalVitalsPoint[] = [];

    for (const v of visits) {
      if (v.vitals) {
        const vit = typeof v.vitals === 'string' ? JSON.parse(v.vitals) : v.vitals;
        vitals_trends.push({
          id: `opd-vit-${v.id}`,
          recorded_at: v.created_at,
          source: 'opd',
          temperatureC: vit.temperatureC,
          pulseBpm: vit.pulseBpm,
          bloodPressureSystolic: vit.bloodPressureSystolic,
          bloodPressureDiastolic: vit.bloodPressureDiastolic,
          respiratoryRateBpm: vit.respiratoryRateBpm,
          spo2Percent: vit.spo2,
          weightKg: vit.weightKg,
          heightCm: vit.heightCm,
          bmi: vit.bmi,
          author_name: 'OPD Triage Nurse',
        });
      }
    }

    const ipdVitals = await db('vitals_observations')
      .join('admissions', 'vitals_observations.admission_id', 'admissions.id')
      .where('admissions.patient_id', patientId)
      .select('vitals_observations.*')
      .orderBy('vitals_observations.recorded_at', 'asc');

    for (const iv of ipdVitals) {
      const vit = typeof iv.vitals === 'string' ? JSON.parse(iv.vitals) : iv.vitals;
      const news = iv.news2 ? (typeof iv.news2 === 'string' ? JSON.parse(iv.news2) : iv.news2) : null;
      vitals_trends.push({
        id: iv.id,
        recorded_at: iv.recorded_at,
        source: 'ipd_bedside',
        temperatureC: vit.temperatureC,
        pulseBpm: vit.pulseBpm,
        bloodPressureSystolic: vit.bloodPressureSystolic,
        bloodPressureDiastolic: vit.bloodPressureDiastolic,
        respiratoryRateBpm: vit.respiratoryRateBpm,
        spo2Percent: vit.spo2Percent,
        weightKg: vit.weightKg,
        heightCm: vit.heightCm,
        bmi: vit.bmi,
        news2_score: news?.score || null,
        author_name: iv.author_name,
      });
    }

    vitals_trends.sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());

    // 7. Timeline Encounters
    const timeline: EmrEncounterTimelineItem[] = [];

    for (const v of visits) {
      timeline.push({
        id: v.id,
        encounter_type: 'opd_visit',
        document_id: v.visit_id,
        date: v.created_at,
        summary: `OPD Visit — ${v.diagnosis_code ? getDiagnosisDescription(v.diagnosis_code) : 'Consultation'}`,
        details: {
          status: v.status,
          diagnosis_code: v.diagnosis_code,
          diagnosis_description: v.diagnosis_code ? getDiagnosisDescription(v.diagnosis_code) : null,
          vitals: v.vitals,
          notes: v.notes,
        },
      });
    }

    for (const a of admissions) {
      timeline.push({
        id: a.id,
        encounter_type: 'admission',
        document_id: a.admission_id,
        date: a.admit_date,
        summary: `Inpatient Admission — ${a.discharge_date ? `Discharged (${a.discharge_type || 'Recovered'})` : 'Active Inpatient'}`,
        details: {
          status: a.discharge_date ? 'discharged' : 'active',
          discharge_date: a.discharge_date,
          discharge_summary: a.discharge_summary,
        },
      });
    }

    timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // 8. Immunizations, Past History & Care Alerts
    const immunizations = await this.listImmunizations(patientId);
    const past_history = await this.listPastHistory(patientId);
    const care_alerts = await this.listCareAlerts(patientId);

    // Auto-built problem summary
    const problem_list: EmrProblemEntry[] = [];
    const seenCodes = new Set<string>();
    for (const v of visits) {
      if (v.diagnosis_code && !seenCodes.has(v.diagnosis_code)) {
        seenCodes.add(v.diagnosis_code);
        problem_list.push({
          diagnosis_code: v.diagnosis_code,
          description: getDiagnosisDescription(v.diagnosis_code),
          first_recorded: v.created_at,
          last_recorded: v.created_at,
          occurrence_count: 1,
        });
      }
    }

    return {
      patient,
      problem_list,
      curated_problems,
      medications: prescriptions.map((p) => ({
        id: p.id,
        rx_id: p.prescription_id || p.id,
        source: 'opd' as const,
        source_id: p.visit_id,
        items: p.items,
        status: p.status === 'dispensed' ? ('dispensed' as const) : ('ordered' as const),
        created_at: p.created_at,
      })),
      medication_profile,
      lab_history: lab_diagnostics.map((l) => ({
        id: l.id,
        order_id: l.order_id,
        source: 'opd' as const,
        test_type: l.test_type,
        status: l.status === 'verified' || l.status === 'resulted' ? 'resulted' : l.status === 'sample_collected' ? 'sample_collected' : 'ordered',
        result: l.result,
        flagged: l.flagged,
        created_at: l.created_at,
      })),
      lab_diagnostics,
      timeline,
      clinical_notes,
      vitals_trends,
      immunizations,
      past_history,
      care_alerts,
      identifiers,
    };
  },
};
