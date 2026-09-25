import crypto from 'node:crypto';
import type {
  CreateHmisExportInput,
  CreateHmisExportResult,
  HmisDiagnosisCount,
  HmisDhis2DataValue,
  HmisDhis2DataValueSet,
  HmisExportRecord,
  HmisLabTestCount,
  HmisSummaryData,
} from '@hms/shared';
import {
  DHIS2_DATA_ELEMENTS,
  DHIS2_CATEGORY_OPTION_COMBOS,
  ICD10_CODES,
  getLocalPeriodBounds,
  ETHIOPIAN_MONTHS,
} from '@hms/shared';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';

export class InvalidPeriodError extends Error {
  constructor(period: string) {
    super(`Invalid period format "${period}". Expected format: YYYY-MM (e.g. 2026-01)`);
    this.name = 'InvalidPeriodError';
  }
}

function getIcd10Name(code: string): string {
  const found = ICD10_CODES.find((c) => c.code.toLowerCase() === code.toLowerCase());
  return found ? found.description : code;
}

function getApproxEthiopianPeriod(gregorianPeriod: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(gregorianPeriod.trim());
  if (!match) return '';
  const gYear = Number(match[1]);
  const gMonth = Number(match[2]);
  const ethYear = gMonth >= 9 ? gYear - 7 : gYear - 8;
  const ethMonthIndex = gMonth >= 9 ? gMonth - 8 : gMonth + 4;
  const ethMonthObj = ETHIOPIAN_MONTHS.find((m) => m.index === ethMonthIndex);
  return `${ethYear}-${ethMonthObj?.name || 'Month'}`;
}

export const hmisExportsService = {
  async aggregatePeriod(period: string): Promise<HmisSummaryData> {
    const { startUtc, endUtc } = getLocalPeriodBounds(period);
    const ethPeriod = getApproxEthiopianPeriod(period);

    // 1. OPD Visits, Demographics & Morbidity
    const opdRows = await db('opd_visits')
      .join('patients', 'opd_visits.patient_id', 'patients.id')
      .select(
        'patients.sex',
        'patients.date_of_birth',
        'opd_visits.diagnosis_code',
        'opd_visits.created_at',
        'opd_visits.status',
      )
      .where('opd_visits.created_at', '>=', startUtc)
      .andWhere('opd_visits.created_at', '<', endUtc)
      .andWhere('opd_visits.is_deleted', false)
      .whereNotIn('opd_visits.status', ['cancelled', 'no_show', 'left_without_being_seen']);

    let maleVisits = 0;
    let femaleVisits = 0;
    let unknownSexVisits = 0;
    let under5 = 0;
    let age5AndAbove = 0;
    let unknownAgeVisits = 0;
    const diagnosisCounts: Record<string, { count: number; under5: number; over5: number }> = {};
    let unmappedDiagnosesCount = 0;

    for (const row of opdRows) {
      const sex = (row.sex || '').toLowerCase();
      if (sex.startsWith('m')) maleVisits++;
      else if (sex.startsWith('f')) femaleVisits++;
      else unknownSexVisits++;

      let isUnder5 = false;
      if (row.date_of_birth) {
        const visitDate = new Date(row.created_at);
        const dob = new Date(row.date_of_birth);
        const ageYears = (visitDate.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
        if (ageYears < 5) {
          under5++;
          isUnder5 = true;
        } else {
          age5AndAbove++;
        }
      } else {
        age5AndAbove++;
        unknownAgeVisits++;
      }

      if (row.diagnosis_code) {
        const code = row.diagnosis_code.trim().toUpperCase();
        if (!diagnosisCounts[code]) {
          diagnosisCounts[code] = { count: 0, under5: 0, over5: 0 };
        }
        diagnosisCounts[code].count++;
        if (isUnder5) diagnosisCounts[code].under5++;
        else diagnosisCounts[code].over5++;

        const isKnownIcd = ICD10_CODES.some((c) => c.code.toLowerCase() === code.toLowerCase());
        if (!isKnownIcd) unmappedDiagnosesCount++;
      }
    }

    const topDiagnoses: HmisDiagnosisCount[] = Object.entries(diagnosisCounts)
      .map(([code, data]) => ({
        code,
        name: getIcd10Name(code),
        count: data.count,
        under_5_count: data.under5,
        age_5_plus_count: data.over5,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // 2. IPD Admissions, Discharges & Inpatient Outcomes
    const admissionsCountRow = await db('admissions')
      .where('created_at', '>=', startUtc)
      .andWhere('created_at', '<', endUtc)
      .andWhere('is_deleted', false)
      .count<{ count: string }>('id as count')
      .first();

    const dischargeRows = await db('admissions')
      .select('discharge_type', 'discharge_date', 'admit_date', 'created_at')
      .whereNotNull('discharge_date')
      .andWhere('discharge_date', '>=', startUtc)
      .andWhere('discharge_date', '<', endUtc)
      .andWhere('is_deleted', false);

    let recoveredCount = 0;
    let diedCount = 0;
    let referredCount = 0;
    let againstMedicalAdviceCount = 0;
    let abscondedCount = 0;
    let totalStayDays = 0;

    for (const d of dischargeRows) {
      const outcome = (d.discharge_type || '').toLowerCase();
      if (outcome === 'died' || outcome === 'death') diedCount++;
      else if (outcome === 'referred' || outcome === 'transfer') referredCount++;
      else if (outcome.includes('advice') || outcome === 'against_medical_advice') againstMedicalAdviceCount++;
      else if (outcome === 'absconded') abscondedCount++;
      else recoveredCount++;

      const admitTime = new Date(d.admit_date || d.created_at).getTime();
      const dischargeTime = new Date(d.discharge_date).getTime();
      const stayDays = Math.max(1, (dischargeTime - admitTime) / (1000 * 60 * 60 * 24));
      totalStayDays += stayDays;
    }

    const totalDischarges = dischargeRows.length;
    const inpatientMortalityRate =
      totalDischarges > 0 ? Math.round((diedCount / totalDischarges) * 10000) / 100 : 0;
    const avgLengthOfStayDays =
      totalDischarges > 0 ? Math.round((totalStayDays / totalDischarges) * 10) / 10 : 0;

    const currentlyAdmittedRow = await db('admissions')
      .whereNull('discharge_date')
      .andWhere('is_deleted', false)
      .count<{ count: string }>('id as count')
      .first();

    // 3. Lab Orders, Results & Turnaround Time
    const labRows = await db('lab_orders')
      .select('test_type', 'status', 'flagged', 'created_at', 'updated_at')
      .where('created_at', '>=', startUtc)
      .andWhere('created_at', '<', endUtc)
      .andWhere('is_deleted', false);

    const totalLabOrders = labRows.length;
    let totalResulted = 0;
    let totalFlagged = 0;
    let totalTurnaroundMinutes = 0;
    let unresultedOrdersCount = 0;
    const testTypeCounts: Record<string, number> = {};

    for (const order of labRows) {
      if (['resulted', 'verified', 'reviewed'].includes(order.status)) {
        totalResulted++;
        if (order.updated_at && order.created_at) {
          const diffMin = (new Date(order.updated_at).getTime() - new Date(order.created_at).getTime()) / (1000 * 60);
          if (diffMin > 0) totalTurnaroundMinutes += diffMin;
        }
      } else {
        unresultedOrdersCount++;
      }
      if (order.flagged) totalFlagged++;
      if (order.test_type) {
        testTypeCounts[order.test_type] = (testTypeCounts[order.test_type] || 0) + 1;
      }
    }

    const avgTurnaroundMinutes =
      totalResulted > 0 ? Math.round(totalTurnaroundMinutes / totalResulted) : 0;

    const testsByType: HmisLabTestCount[] = Object.entries(testTypeCounts)
      .map(([test_type, count]) => ({ test_type, count }))
      .sort((a, b) => b.count - a.count);

    // 4. Pharmacy & Prescriptions
    const rxRows = await db('prescriptions')
      .select('status')
      .where('created_at', '>=', startUtc)
      .andWhere('created_at', '<', endUtc)
      .andWhere('is_deleted', false);

    const totalPrescriptions = rxRows.length;
    const totalDispensed = rxRows.filter((r) => r.status === 'dispensed').length;

    const outOfStockRow = await db('inventory_items')
      .where('is_deleted', false)
      .andWhere('stock_qty', '<=', 0)
      .count<{ count: string }>('id as count')
      .first();

    // 5. Referrals
    const refRows = await db('referrals')
      .select('direction', 'status')
      .where('created_at', '>=', startUtc)
      .andWhere('created_at', '<', endUtc)
      .andWhere('is_deleted', false);

    const outboundCount = refRows.filter((r) => r.direction === 'out').length;
    const inboundCount = refRows.filter((r) => r.direction === 'in').length;
    const feedbackReceivedCount = refRows.filter((r) => r.status === 'completed' && r.direction === 'out').length;

    // 6. Billing & Financial Ledger (Net Cash, CBHI, Waivers, Refunds)
    const invoiceRows = await db('invoices')
      .select('amount', 'payer_category', 'status', 'discount_amount')
      .where('created_at', '>=', startUtc)
      .andWhere('created_at', '<', endUtc)
      .andWhere('is_deleted', false);

    let totalBilled = 0;
    let cbhiRevenue = 0;
    let feeWaiverAmount = 0;

    for (const inv of invoiceRows) {
      const amt = Number(inv.amount) || 0;
      totalBilled += amt;
      const cat = (inv.payer_category || '').toLowerCase();
      if (cat.includes('waiver')) feeWaiverAmount += amt;
      if (inv.discount_amount) feeWaiverAmount += Number(inv.discount_amount);
      if (cat === 'cbhi') cbhiRevenue += amt;
    }

    // Direct Cash Collected from payments table in period
    let grossCashCollected = 0;
    const hasPaymentsTable = await db.schema.hasTable('payments');
    if (hasPaymentsTable) {
      const paymentRows = await db('payments')
        .where('created_at', '>=', startUtc)
        .andWhere('created_at', '<', endUtc)
        .sum<{ total: string }>('tendered_amount as total')
        .first();
      grossCashCollected = Number(paymentRows?.total || 0);
    } else {
      grossCashCollected = invoiceRows
        .filter((inv) => (inv.payer_category || '').toLowerCase() === 'cash' && inv.status === 'paid')
        .reduce((sum, inv) => sum + Number(inv.amount), 0);
    }

    // Deduct Approved Refunds
    let refundsDeducted = 0;
    const hasRefundsTable = await db.schema.hasTable('refunds');
    if (hasRefundsTable) {
      const refundRows = await db('refunds')
        .where('status', 'approved')
        .andWhere('created_at', '>=', startUtc)
        .andWhere('created_at', '<', endUtc)
        .sum<{ total: string }>('amount as total')
        .first();
      refundsDeducted = Number(refundRows?.total || 0);
    }

    const netCashCollected = Math.max(0, grossCashCollected - refundsDeducted);

    // 7. Data Quality & Pre-Export Validation
    const validationWarnings: string[] = [];
    if (maleVisits + femaleVisits + unknownSexVisits !== opdRows.length) {
      validationWarnings.push('OPD Sex counts do not sum to total visits.');
    }
    if (under5 + age5AndAbove !== opdRows.length) {
      validationWarnings.push('OPD Age counts do not sum to total visits.');
    }
    if (unmappedDiagnosesCount > 0) {
      validationWarnings.push(`${unmappedDiagnosesCount} OPD visits recorded unmapped or non-standard diagnosis codes.`);
    }
    if (unresultedOrdersCount > totalLabOrders * 0.4 && totalLabOrders > 5) {
      validationWarnings.push(`High proportion of unresulted lab orders (${unresultedOrdersCount} of ${totalLabOrders}).`);
    }

    const completenessScore = Math.max(
      70,
      Math.min(100, Math.round(100 - (unmappedDiagnosesCount * 2 + (validationWarnings.length > 0 ? 5 : 0)))),
    );

    return {
      period,
      ethiopian_period: ethPeriod,
      generated_at: new Date().toISOString(),
      opd: {
        total_visits: opdRows.length,
        male_visits: maleVisits,
        female_visits: femaleVisits,
        unknown_sex_visits: unknownSexVisits,
        under_5: under5,
        age_5_and_above: age5AndAbove,
        unknown_age_visits: unknownAgeVisits,
        top_diagnoses: topDiagnoses,
      },
      ipd: {
        total_admissions: Number(admissionsCountRow?.count || 0),
        total_discharges: totalDischarges,
        currently_admitted: Number(currentlyAdmittedRow?.count || 0),
        recovered_count: recoveredCount,
        died_count: diedCount,
        referred_count: referredCount,
        against_medical_advice_count: againstMedicalAdviceCount,
        absconded_count: abscondedCount,
        inpatient_mortality_rate: inpatientMortalityRate,
        avg_length_of_stay_days: avgLengthOfStayDays,
        midnight_bed_census: Number(currentlyAdmittedRow?.count || 0),
      },
      lab: {
        total_orders: totalLabOrders,
        total_resulted: totalResulted,
        total_flagged: totalFlagged,
        avg_turnaround_minutes: avgTurnaroundMinutes,
        tests_by_type: testsByType,
      },
      pharmacy: {
        total_prescriptions: totalPrescriptions,
        total_items_dispensed: totalDispensed,
        total_dosage_units_dispensed: totalDispensed,
        stockout_items_count: Number(outOfStockRow?.count || 0),
      },
      referrals: {
        outbound_count: outboundCount,
        inbound_count: inboundCount,
        feedback_received_count: feedbackReceivedCount,
      },
      billing: {
        total_billed: Math.round(totalBilled * 100) / 100,
        net_cash_collected: Math.round(netCashCollected * 100) / 100,
        cbhi_claims_billed: Math.round(cbhiRevenue * 100) / 100,
        fee_waiver_subsidy: Math.round(feeWaiverAmount * 100) / 100,
        refunds_deducted: Math.round(refundsDeducted * 100) / 100,
      },
      data_quality: {
        completeness_score: completenessScore,
        is_valid: validationWarnings.length === 0,
        unmapped_diagnoses_count: unmappedDiagnosesCount,
        unresulted_orders_count: unresultedOrdersCount,
        validation_warnings: validationWarnings,
      },
    };
  },

  formatDhis2Payload(
    summary: HmisSummaryData,
    format: 'json' | 'csv',
    orgUnit = 'ETH_HOSPITAL_PRIMARY_01',
  ): { payload: string; contentType: string; filename: string; checksum: string } {
    const period = summary.period.replace('-', ''); // e.g. 202601 for monthly DHIS2 period

    const dataValues: HmisDhis2DataValue[] = [
      {
        dataElement: DHIS2_DATA_ELEMENTS.OPD_TOTAL,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.opd.total_visits,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.OPD_UNDER_5,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.MALE_UNDER_5,
        period,
        orgUnit,
        value: summary.opd.under_5,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.OPD_OVER_5,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.MALE_5_PLUS,
        period,
        orgUnit,
        value: summary.opd.age_5_and_above,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.OPD_MALE,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.opd.male_visits,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.OPD_FEMALE,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.opd.female_visits,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.IPD_TOTAL_ADMISSIONS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.ipd.total_admissions,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.IPD_TOTAL_DISCHARGES,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.ipd.total_discharges,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.IPD_DEATHS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.ipd.died_count,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.IPD_RECOVERED,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.ipd.recovered_count,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.IPD_ALOS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.ipd.avg_length_of_stay_days,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.LAB_TOTAL_TESTS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.lab.total_orders,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.LAB_FLAGGED_RESULTS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.lab.total_flagged,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.PHARM_DISPENSED,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.pharmacy.total_items_dispensed,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.REF_OUTBOUND,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.referrals.outbound_count,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.REF_INBOUND,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.referrals.inbound_count,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.FIN_CBHI_REVENUE,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.billing.cbhi_claims_billed,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.FIN_CASH_REVENUE,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.billing.net_cash_collected,
      },
      {
        dataElement: DHIS2_DATA_ELEMENTS.FIN_FEE_WAIVERS,
        categoryOptionCombo: DHIS2_CATEGORY_OPTION_COMBOS.DEFAULT,
        period,
        orgUnit,
        value: summary.billing.fee_waiver_subsidy,
      },
    ];

    let payload = '';
    let contentType = '';
    let filename = '';

    if (format === 'csv') {
      const header = 'dataElement,period,orgUnit,categoryOptionCombo,attributeOptionCombo,value,storedBy,timestamp';
      const rows = dataValues.map(
        (dv) =>
          `"${dv.dataElement}","${dv.period}","${dv.orgUnit || ''}","${dv.categoryOptionCombo || ''}","","${dv.value}","HMS_SYSTEM","${summary.generated_at}"`,
      );
      payload = [header, ...rows].join('\n');
      contentType = 'text/csv; charset=utf-8';
      filename = `dhis2_export_${summary.period}.csv`;
    } else {
      const dataValueSet: HmisDhis2DataValueSet = {
        dataSet: 'ETH_HMIS_MONTHLY_FACILITY_DATASET_V2',
        completeDate: summary.generated_at,
        period,
        orgUnit,
        dataValues,
      };
      payload = JSON.stringify(dataValueSet, null, 2);
      contentType = 'application/json; charset=utf-8';
      filename = `dhis2_export_${summary.period}.json`;
    }

    const checksum = crypto.createHash('sha256').update(payload).digest('hex');

    return {
      payload,
      contentType,
      filename,
      checksum,
    };
  },

  async createExport(input: CreateHmisExportInput, actorId: string): Promise<CreateHmisExportResult> {
    const summary = await this.aggregatePeriod(input.period);
    const { payload, contentType, filename, checksum } = this.formatDhis2Payload(summary, input.format);

    const exportRecord = await db.transaction(async (trx) => {
      const exportId = await generateNextDocumentId('EXP');

      // Check existing version count for period
      const existing = await trx('hmis_exports').where('period', input.period).count<{ count: string }>('id as count').first();
      const version = (Number(existing?.count || 0)) + 1;

      const [inserted] = await trx('hmis_exports')
        .insert({
          export_id: exportId,
          period: input.period,
          ethiopian_period: summary.ethiopian_period,
          indicator_set: input.indicator_set || 'full_hmis_indicators',
          status: input.status || 'draft',
          version,
          checksum,
          file_path: filename,
          submitted_by: actorId,
          submitted_at: trx.fn.now(),
          completeness_score: summary.data_quality.completeness_score,
          is_closed: false,
          validation_errors: JSON.stringify(summary.data_quality.validation_warnings),
        })
        .returning('*');

      await recordAuditLog(
        { userId: actorId, tableName: 'hmis_exports', recordId: inserted.id, action: 'create' },
        trx,
      );

      const submitter = inserted.submitted_by
        ? await trx('staff').select('name').where('id', inserted.submitted_by).first()
        : null;

      return {
        ...inserted,
        submitter_name: submitter?.name || null,
        data: summary,
      } as HmisExportRecord;
    });

    return {
      export: exportRecord,
      payload,
      contentType,
      filename,
      checksum,
    };
  },

  async approveExport(id: string, approverId: string): Promise<HmisExportRecord> {
    return await db.transaction(async (trx) => {
      const [updated] = await trx('hmis_exports')
        .where('id', id)
        .orWhere('export_id', id)
        .update({
          status: 'approved',
          approver_id: approverId,
          approved_at: trx.fn.now(),
          is_closed: true,
          updated_at: trx.fn.now(),
        })
        .returning('*');

      if (!updated) {
        throw new Error(`Export ${id} not found`);
      }

      await recordAuditLog(
        { userId: approverId, tableName: 'hmis_exports', recordId: updated.id, action: 'update' },
        trx,
      );

      const approver = await trx('staff').select('name').where('id', approverId).first();
      return {
        ...updated,
        approver_name: approver?.name || null,
      } as HmisExportRecord;
    });
  },

  async listExports(): Promise<HmisExportRecord[]> {
    const records = await db('hmis_exports')
      .leftJoin('staff as submitters', 'hmis_exports.submitted_by', 'submitters.id')
      .leftJoin('staff as approvers', 'hmis_exports.approver_id', 'approvers.id')
      .select(
        'hmis_exports.id',
        'hmis_exports.export_id',
        'hmis_exports.period',
        'hmis_exports.ethiopian_period',
        'hmis_exports.indicator_set',
        'hmis_exports.status',
        'hmis_exports.version',
        'hmis_exports.checksum',
        'hmis_exports.file_path',
        'hmis_exports.submitted_by',
        'submitters.name as submitter_name',
        'hmis_exports.submitted_at',
        'hmis_exports.approver_id',
        'approvers.name as approver_name',
        'hmis_exports.approved_at',
        'hmis_exports.completeness_score',
        'hmis_exports.is_closed',
        'hmis_exports.created_at',
        'hmis_exports.updated_at',
      )
      .orderBy('hmis_exports.created_at', 'desc');

    return records;
  },

  async getExportById(id: string): Promise<HmisExportRecord | undefined> {
    const record = await db('hmis_exports')
      .leftJoin('staff as submitters', 'hmis_exports.submitted_by', 'submitters.id')
      .leftJoin('staff as approvers', 'hmis_exports.approver_id', 'approvers.id')
      .select(
        'hmis_exports.id',
        'hmis_exports.export_id',
        'hmis_exports.period',
        'hmis_exports.ethiopian_period',
        'hmis_exports.indicator_set',
        'hmis_exports.status',
        'hmis_exports.version',
        'hmis_exports.checksum',
        'hmis_exports.file_path',
        'hmis_exports.submitted_by',
        'submitters.name as submitter_name',
        'hmis_exports.submitted_at',
        'hmis_exports.approver_id',
        'approvers.name as approver_name',
        'hmis_exports.approved_at',
        'hmis_exports.completeness_score',
        'hmis_exports.is_closed',
        'hmis_exports.created_at',
        'hmis_exports.updated_at',
      )
      .where((qb) => {
        qb.where('hmis_exports.id', id).orWhere('hmis_exports.export_id', id);
      })
      .first();

    return record;
  },
};
