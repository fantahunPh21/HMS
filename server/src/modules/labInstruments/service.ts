import type { Knex } from 'knex';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';
import {
  evaluateWestgardRules,
  calculateEgfr,
  calculateAnionGap,
  calculateAgRatio,
  calculateLdl,
  checkDeltaVariance,
  type InstrumentStatus,
  type InstrumentType,
  type ConnectivityType,
  type ProtocolType,
  type QcLevel,
  type WestgardRule,
  type SpecimenChainEvent,
  type CultureStage,
  type AstSusceptibility,
} from '@hms/shared';

export interface CreateInstrumentInput {
  name: string;
  make: string;
  model: string;
  serial_number: string;
  department: InstrumentType;
  bench_location: string;
  connectivity_type: ConnectivityType;
  protocol: ProtocolType;
  capacity_tests_per_hour?: number;
  ip_address?: string;
  port?: number;
  vendor_contact?: string;
  next_service_date?: string;
  warranty_expiry?: string;
}

export interface CreateMappingInput {
  test_type: string;
  instrument_id: string;
  method_name: string;
  instrument_test_code: string;
  units: string;
  decimal_precision?: number;
  ref_range_low?: number;
  ref_range_high?: number;
  ref_range_text?: string;
  critical_low?: number;
  critical_high?: number;
  is_primary?: boolean;
}

export interface RecordQcRunInput {
  qc_material_id: string;
  observed_value: number;
  corrective_action?: string;
}

export class QcFailureBlockingError extends Error {
  constructor(instrumentName: string, testType: string, rule: string) {
    super(`QC Failure on ${instrumentName} for ${testType} (${rule}). Result release blocked until corrective action is signed off.`);
    this.name = 'QcFailureBlockingError';
  }
}

export const labInstrumentsService = {
  // 1. Instruments Master
  async listInstruments() {
    const instruments = await db('lab_instruments')
      .where({ is_deleted: false })
      .orderBy('department', 'asc')
      .orderBy('name', 'asc');

    const mappings = await db('lab_test_instrument_mappings');
    const reagents = await db('instrument_reagent_lots').where({ status: 'active' });

    return instruments.map((inst) => ({
      ...inst,
      mapped_tests: mappings.filter((m) => m.instrument_id === inst.id),
      active_reagents: reagents.filter((r) => r.instrument_id === inst.id),
    }));
  },

  async getInstrumentById(id: string) {
    return db('lab_instruments').where({ id, is_deleted: false }).first();
  },

  async createInstrument(input: CreateInstrumentInput, actorId: string) {
    return db.transaction(async (trx) => {
      const code = await generateNextDocumentId('INST');
      const [inst] = await trx('lab_instruments')
        .insert({
          ...input,
          instrument_code: code,
          status: 'active',
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_instruments', recordId: inst.id, action: 'create' },
        trx,
      );

      return inst;
    });
  },

  async updateStatus(id: string, status: InstrumentStatus, actorId: string) {
    return db.transaction(async (trx) => {
      const [updated] = await trx('lab_instruments')
        .where({ id })
        .update({
          status,
          updated_at: trx.fn.now(),
          version: trx.raw('version + 1'),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_instruments', recordId: id, action: 'update' },
        trx,
      );

      return updated;
    });
  },

  // 2. Test Mappings & Method Selection
  async listMappings(testType?: string) {
    const q = db('lab_test_instrument_mappings')
      .join('lab_instruments', 'lab_test_instrument_mappings.instrument_id', 'lab_instruments.id')
      .select(
        'lab_test_instrument_mappings.*',
        'lab_instruments.name as instrument_name',
        'lab_instruments.status as instrument_status',
        'lab_instruments.bench_location',
      );

    if (testType) {
      q.where('lab_test_instrument_mappings.test_type', testType);
    }

    return q.orderBy('lab_test_instrument_mappings.is_primary', 'desc');
  },

  async getResolvedInstrumentForTest(testType: string) {
    const mappings = await this.listMappings(testType);
    if (!mappings.length) return null;

    // Prefer active primary, otherwise active backup
    const activePrimary = mappings.find((m) => m.is_primary && m.instrument_status === 'active');
    if (activePrimary) return activePrimary;

    const activeBackup = mappings.find((m) => m.instrument_status === 'active');
    if (activeBackup) return activeBackup;

    // Return any mapping if none active (will show warning)
    return mappings[0];
  },

  async createMapping(input: CreateMappingInput, actorId: string) {
    return db.transaction(async (trx) => {
      const [mapping] = await trx('lab_test_instrument_mappings')
        .insert(input)
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'lab_test_instrument_mappings', recordId: mapping.id, action: 'create' },
        trx,
      );

      return mapping;
    });
  },

  // 3. Quality Control (QC) & Westgard Evaluation
  async listQcMaterials(instrumentId?: string) {
    const q = db('qc_materials')
      .join('lab_instruments', 'qc_materials.instrument_id', 'lab_instruments.id')
      .select('qc_materials.*', 'lab_instruments.name as instrument_name')
      .where('qc_materials.is_active', true);

    if (instrumentId) {
      q.where('qc_materials.instrument_id', instrumentId);
    }

    return q;
  },

  async listQcRuns(instrumentId?: string, testType?: string, limit = 50) {
    const q = db('qc_runs')
      .join('qc_materials', 'qc_runs.qc_material_id', 'qc_materials.id')
      .join('lab_instruments', 'qc_runs.instrument_id', 'lab_instruments.id')
      .leftJoin('staff as tech', 'qc_runs.technician_id', 'tech.id')
      .leftJoin('staff as verifier', 'qc_runs.verified_by', 'verifier.id')
      .select(
        'qc_runs.*',
        'qc_materials.control_name',
        'qc_materials.level as control_level',
        'qc_materials.target_mean',
        'qc_materials.target_sd',
        'lab_instruments.name as instrument_name',
        'tech.name as technician_name',
        'verifier.name as verifier_name',
      );

    if (instrumentId) q.where('qc_runs.instrument_id', instrumentId);
    if (testType) q.where('qc_runs.test_type', testType);

    return q.orderBy('qc_runs.run_timestamp', 'desc').limit(limit);
  },

  async recordQcRun(input: RecordQcRunInput, actorId: string) {
    return db.transaction(async (trx) => {
      const material = await trx('qc_materials').where({ id: input.qc_material_id }).first();
      if (!material) throw new Error('QC Material not found');

      // Fetch historical values for multirule checks
      const historicalRuns = await trx('qc_runs')
        .where({ qc_material_id: input.qc_material_id })
        .orderBy('run_timestamp', 'desc')
        .limit(10);

      const historicalValues = historicalRuns.map((r) => Number(r.observed_value)).reverse();

      const evaluation = evaluateWestgardRules(
        Number(input.observed_value),
        Number(material.target_mean),
        Number(material.target_sd),
        historicalValues,
      );

      const [qcRun] = await trx('qc_runs')
        .insert({
          qc_material_id: material.id,
          instrument_id: material.instrument_id,
          test_type: material.test_type,
          observed_value: input.observed_value,
          z_score: evaluation.zScore,
          status: evaluation.status,
          violated_rule: evaluation.violatedRule || null,
          corrective_action: input.corrective_action || null,
          technician_id: actorId,
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'qc_runs', recordId: qcRun.id, action: 'create' },
        trx,
      );

      return qcRun;
    });
  },

  async signOffQcViolation(qcRunId: string, correctiveAction: string, actorId: string) {
    return db.transaction(async (trx) => {
      const [updated] = await trx('qc_runs')
        .where({ id: qcRunId })
        .update({
          status: 'passed',
          corrective_action: correctiveAction,
          verified_by: actorId,
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'qc_runs', recordId: qcRunId, action: 'update' },
        trx,
      );

      return updated;
    });
  },

  async checkQcReleaseBlock(instrumentId: string, testType: string) {
    const latestRun = await db('qc_runs')
      .where({ instrument_id: instrumentId, test_type: testType })
      .orderBy('run_timestamp', 'desc')
      .first();

    if (latestRun && latestRun.status === 'rejected' && !latestRun.verified_by) {
      const inst = await db('lab_instruments').where({ id: instrumentId }).first();
      throw new QcFailureBlockingError(inst?.name || 'Instrument', testType, latestRun.violated_rule || 'Westgard Reject');
    }
  },

  // 4. Specimen Chain of Custody & Tracking
  async ensureSpecimen(orderId: string, sampleType = 'whole_blood', actorId: string) {
    return db.transaction(async (trx) => {
      const existing = await trx('specimen_tracking').where({ order_id: orderId }).first();
      if (existing) return existing;

      const barcode = await generateNextDocumentId('SPEC');
      const [specimen] = await trx('specimen_tracking')
        .insert({
          specimen_id: barcode,
          order_id: orderId,
          sample_type: sampleType,
          current_status: 'collected',
          collected_at: trx.fn.now(),
        })
        .returning('*');

      await trx('specimen_events').insert({
        specimen_id: specimen.id,
        event: 'collected',
        location: 'Phlebotomy / Bedside',
        operator_id: actorId,
      });

      return specimen;
    });
  },

  async logSpecimenEvent(specimenId: string, event: SpecimenChainEvent, location: string, notes: string | undefined, actorId: string) {
    return db.transaction(async (trx) => {
      const specimen = await trx('specimen_tracking').where({ id: specimenId }).orWhere({ specimen_id: specimenId }).first();
      if (!specimen) throw new Error('Specimen not found');

      await trx('specimen_tracking')
        .where({ id: specimen.id })
        .update({
          current_status: event,
          received_at: event === 'received_in_lab' ? trx.fn.now() : specimen.received_at,
          updated_at: trx.fn.now(),
        });

      const [log] = await trx('specimen_events')
        .insert({
          specimen_id: specimen.id,
          event,
          location,
          notes,
          operator_id: actorId,
        })
        .returning('*');

      return log;
    });
  },

  async updateSpecimenStorage(specimenId: string, rackId: string, rackPosition: string, storageLocation: string, actorId: string) {
    return db.transaction(async (trx) => {
      const [updated] = await trx('specimen_tracking')
        .where({ id: specimenId })
        .orWhere({ specimen_id: specimenId })
        .update({
          rack_id: rackId,
          rack_position: rackPosition,
          storage_location: storageLocation,
          current_status: 'stored_in_rack',
          updated_at: trx.fn.now(),
        })
        .returning('*');

      await trx('specimen_events').insert({
        specimen_id: updated.id,
        event: 'stored_in_rack',
        location: `${storageLocation} - ${rackId} [${rackPosition}]`,
        operator_id: actorId,
      });

      return updated;
    });
  },

  // 5. Microbiology & Antibiotic Susceptibility Testing (AST)
  async getCultureByOrderId(orderId: string) {
    return db('microbiology_cultures')
      .leftJoin('staff', 'microbiology_cultures.technician_id', 'staff.id')
      .select('microbiology_cultures.*', 'staff.name as technician_name')
      .where('microbiology_cultures.order_id', orderId)
      .first();
  },

  async saveCultureRecord(
    orderId: string,
    data: {
      stage: CultureStage;
      organism_identified?: string;
      colony_count?: string;
      preliminary_report?: string;
      final_report?: string;
      sensitivities?: Array<{ antibiotic: string; mic_value?: string; susceptibility: AstSusceptibility }>;
    },
    actorId: string,
  ) {
    return db.transaction(async (trx) => {
      const existing = await trx('microbiology_cultures').where({ order_id: orderId }).first();

      if (existing) {
        const [updated] = await trx('microbiology_cultures')
          .where({ id: existing.id })
          .update({
            stage: data.stage,
            organism_identified: data.organism_identified || existing.organism_identified,
            colony_count: data.colony_count || existing.colony_count,
            preliminary_report: data.preliminary_report || existing.preliminary_report,
            final_report: data.final_report || existing.final_report,
            sensitivities: JSON.stringify(data.sensitivities || existing.sensitivities),
            technician_id: actorId,
            updated_at: trx.fn.now(),
          })
          .returning('*');

        return updated;
      }

      const [created] = await trx('microbiology_cultures')
        .insert({
          order_id: orderId,
          stage: data.stage,
          organism_identified: data.organism_identified,
          colony_count: data.colony_count,
          preliminary_report: data.preliminary_report,
          final_report: data.final_report,
          sensitivities: JSON.stringify(data.sensitivities || []),
          technician_id: actorId,
        })
        .returning('*');

      return created;
    });
  },

  // 6. Ingest Interface Message (HL7 / ASTM / CSV Parser)
  async ingestInterfacePayload(
    instrumentId: string,
    rawPayload: string,
    protocol: ProtocolType,
    actorId: string,
  ) {
    return db.transaction(async (trx) => {
      // Ingest parser supporting CSV line format: SPECIMEN_BARCODE,TEST_CODE,RESULT_VALUE,FLAGS
      // Or HL7 OBR/OBX segments
      let specimenBarcode: string | null = null;
      let testCode: string | null = null;
      let resultVal: string | null = null;
      let flags: string | null = null;
      let parsedStatus: 'success' | 'parsed_with_warnings' | 'failed' = 'success';

      try {
        if (rawPayload.includes(',')) {
          // CSV drop: SPEC-0001,HGB,14.2,NORMAL
          const parts = rawPayload.trim().split(',');
          specimenBarcode = parts[0]?.trim() || null;
          testCode = parts[1]?.trim() || null;
          resultVal = parts[2]?.trim() || null;
          flags = parts[3]?.trim() || null;
        } else if (rawPayload.includes('|')) {
          // HL7 OBX snippet: OBX|1|NM|HGB||13.8|g/dL|12-17|N|||F
          const lines = rawPayload.split('\n');
          for (const line of lines) {
            if (line.startsWith('OBR')) {
              const obrParts = line.split('|');
              specimenBarcode = obrParts[2] || obrParts[3] || null;
            }
            if (line.startsWith('OBX')) {
              const obxParts = line.split('|');
              testCode = obxParts[3] || null;
              resultVal = obxParts[5] || null;
              flags = obxParts[8] || null;
            }
          }
        } else {
          parsedStatus = 'parsed_with_warnings';
        }
      } catch (err: any) {
        parsedStatus = 'failed';
      }

      const [msgLog] = await trx('interface_messages')
        .insert({
          instrument_id: instrumentId,
          direction: 'inbound',
          protocol,
          raw_payload: rawPayload,
          parsed_status: parsedStatus,
          specimen_barcode: specimenBarcode,
          error_details: parsedStatus === 'failed' ? 'Invalid payload syntax' : null,
        })
        .returning('*');

      return {
        message: msgLog,
        extracted: {
          specimen_barcode: specimenBarcode,
          test_code: testCode,
          result_value: resultVal,
          flags,
        },
      };
    });
  },

  // 7. Maintenance & Reagent Management
  async listMaintenanceLogs(instrumentId?: string) {
    const q = db('instrument_maintenance_logs')
      .join('lab_instruments', 'instrument_maintenance_logs.instrument_id', 'lab_instruments.id')
      .leftJoin('staff', 'instrument_maintenance_logs.performed_by', 'staff.id')
      .select('instrument_maintenance_logs.*', 'lab_instruments.name as instrument_name', 'staff.name as technician_name');

    if (instrumentId) q.where('instrument_maintenance_logs.instrument_id', instrumentId);
    return q.orderBy('instrument_maintenance_logs.created_at', 'desc');
  },

  async logMaintenance(
    instrumentId: string,
    taskType: 'daily' | 'weekly' | 'monthly' | 'calibration' | 'breakdown',
    taskName: string,
    status: 'passed' | 'failed' | 'in_progress',
    notes: string | undefined,
    actorId: string,
  ) {
    return db.transaction(async (trx) => {
      const [log] = await trx('instrument_maintenance_logs')
        .insert({
          instrument_id: instrumentId,
          task_type: taskType,
          task_name: taskName,
          status,
          notes,
          performed_by: actorId,
        })
        .returning('*');

      if (status === 'failed' && taskType === 'breakdown') {
        await trx('lab_instruments').where({ id: instrumentId }).update({ status: 'out_of_service' });
      }

      return log;
    });
  },

  // 8. Delta Check Helper
  async evaluateDeltaCheck(patientMrn: string, testType: string, currentVal: number) {
    if (isNaN(currentVal)) return null;

    const priorOrder = await db('lab_orders')
      .join('opd_visits', 'lab_orders.visit_id', 'opd_visits.id')
      .join('patients', 'opd_visits.patient_id', 'patients.id')
      .where('patients.mrn', patientMrn)
      .where('lab_orders.test_type', testType)
      .whereIn('lab_orders.status', ['resulted', 'verified', 'reviewed'])
      .orderBy('lab_orders.created_at', 'desc')
      .first();

    if (!priorOrder || !priorOrder.result) return null;

    const numericPrior = parseFloat(priorOrder.result);
    if (isNaN(numericPrior)) return null;

    return checkDeltaVariance(currentVal, numericPrior, 35);
  },
};
