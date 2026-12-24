import type { IntegrityAnomaly, ReconciliationReport } from '@hms/shared';
import { db } from '../../db/knex.js';

export const reconciliationService = {
  async runFullReconciliation(): Promise<ReconciliationReport & { metrics?: Record<string, number> }> {
    const anomalies: IntegrityAnomaly[] = [];

    // 1. Check orders with no charges (Billing leakage)
    const hasChargesTable = await db.schema.hasTable('charges');
    const unbilledDispensesCount = 0;
    let unresultedOrdersCount = 0;

    if (hasChargesTable) {
      const ordersWithoutCharges = await db('lab_orders')
        .joinRaw("LEFT JOIN charges ON charges.source_id = lab_orders.id::text AND charges.source_type = 'lab_order'")
        .whereNull('charges.id')
        .andWhere('lab_orders.is_deleted', false)
        .select('lab_orders.id', 'lab_orders.order_id');

      if (ordersWithoutCharges.length > 0) {
        anomalies.push({
          code: 'BILL_001_ORDERS_WITHOUT_CHARGES',
          category: 'billing',
          severity: 'warning',
          title: 'Lab Orders Missing Billing Charges',
          description: `${ordersWithoutCharges.length} active lab orders have no corresponding record in the charges ledger.`,
          affectedCount: ordersWithoutCharges.length,
          entityIds: ordersWithoutCharges.map((o) => o.order_id || o.id),
          recommendedAction: 'Post missing charges or verify if orders were marked complimentary.',
        });
      }
    }

    // 2. Check unacknowledged critical lab values
    const unreadCriticals = await db('lab_orders')
      .where('flagged', true)
      .whereNotIn('status', ['reviewed'])
      .andWhere('is_deleted', false)
      .select('id', 'order_id');

    if (unreadCriticals.length > 0) {
      anomalies.push({
        code: 'LAB_001_UNACKNOWLEDGED_CRITICALS',
        category: 'lab',
        severity: 'critical',
        title: 'Unacknowledged Critical Laboratory Values',
        description: `${unreadCriticals.length} panic/critical lab results are pending clinician acknowledgement.`,
        affectedCount: unreadCriticals.length,
        entityIds: unreadCriticals.map((o) => o.order_id || o.id),
        recommendedAction: 'Alert attending physician and charge nurse immediately.',
      });
    }

    // 3. Check stuck OPD encounters (> 24 hours in progress)
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const stuckEncounters = await db('opd_visits')
      .whereIn('status', ['waiting', 'in_triage', 'in_consultation'])
      .andWhere('created_at', '<', oneDayAgo)
      .andWhere('is_deleted', false)
      .select('id', 'visit_id');

    if (stuckEncounters.length > 0) {
      anomalies.push({
        code: 'CLIN_001_STUCK_ENCOUNTERS',
        category: 'clinical',
        severity: 'warning',
        title: 'Stuck OPD Visits Exceeding 24h',
        description: `${stuckEncounters.length} outpatient encounters have remained open without closure for over 24 hours.`,
        affectedCount: stuckEncounters.length,
        entityIds: stuckEncounters.map((e) => e.visit_id || e.id),
        recommendedAction: 'Review open visits, verify if consultation completed, or mark as left_without_being_seen.',
      });
    }

    // 4. Check Bed / Admission Mismatches (Occupied bed with no active admission)
    const hasBedsTable = await db.schema.hasTable('beds');
    if (hasBedsTable) {
      const occupiedBedsWithoutAdmission = await db('beds')
        .leftJoin('admissions', (join) => {
          join.on('beds.id', '=', 'admissions.bed_id').andOnNull('admissions.discharge_date').andOn('admissions.is_deleted', '=', db.raw('false'));
        })
        .where('beds.status', 'occupied')
        .andWhere('beds.is_deleted', false)
        .whereNull('admissions.id')
        .select('beds.id', 'beds.bed_id');

      if (occupiedBedsWithoutAdmission.length > 0) {
        anomalies.push({
          code: 'IPD_001_BED_WITHOUT_ADMISSION',
          category: 'ipd',
          severity: 'warning',
          title: 'Beds Marked Occupied Without Active Admission',
          description: `${occupiedBedsWithoutAdmission.length} ward beds are flagged as occupied but have no active admission record.`,
          affectedCount: occupiedBedsWithoutAdmission.length,
          entityIds: occupiedBedsWithoutAdmission.map((b) => b.bed_id || b.id),
          recommendedAction: 'Reconcile ward census and transition unassigned beds to available or needs_cleaning.',
        });
      }
    }

    // 5. Query live operational counts for telemetry metrics
    const [pendingOrders] = await db('lab_orders').whereIn('status', ['ordered', 'sample_collected']).count('id as count');
    unresultedOrdersCount = Number(pendingOrders?.count || 0);

    const hasOutboxTable = await db.schema.hasTable('outbox_events');
    let outboxPendingCount = 0;
    if (hasOutboxTable) {
      const [pendingEvents] = await db('outbox_events').where('status', 'pending').count('id as count');
      outboxPendingCount = Number(pendingEvents?.count || 0);
    }

    const criticalCount = anomalies.filter((a) => a.severity === 'critical').length;
    const warningCount = anomalies.filter((a) => a.severity === 'warning').length;

    return {
      generated_at: new Date().toISOString(),
      total_anomalies_count: anomalies.length,
      critical_count: criticalCount,
      warning_count: warningCount,
      anomalies,
      metrics: {
        unbilled_dispenses_count: unbilledDispensesCount,
        unresulted_orders_count: unresultedOrdersCount,
        outbox_pending_count: outboxPendingCount,
      },
    };
  },
};
