import type {
  ActivityVolumeMetrics,
  BedOccupancyMetrics,
  HospitalAnalyticsDashboard,
  InventoryAlertItem,
  InventoryAlertMetrics,
  RevenuePayerMetrics,
  WardBedOccupancy,
} from '@hms/shared';
import { db } from '../../db/knex.js';

export const analyticsService = {
  async getHospitalDashboard(): Promise<HospitalAnalyticsDashboard> {
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

    // 1. Bed Occupancy
    const wards = await db('departments')
      .where({ type: 'Ward' })
      .select('id', 'name');

    const allBeds = await db('beds')
      .where('is_deleted', false)
      .select('id', 'ward_id', 'status');

    const totalBeds = allBeds.length;
    let totalOccupied = 0;
    let totalAvailable = 0;

    const wardStats: WardBedOccupancy[] = wards.map((ward) => {
      const wardBeds = allBeds.filter((b) => b.ward_id === ward.id);
      const occupied = wardBeds.filter((b) => b.status === 'occupied').length;
      const available = wardBeds.filter((b) => b.status === 'available').length;
      totalOccupied += occupied;
      totalAvailable += available;

      const rate = wardBeds.length > 0 ? Math.round((occupied / wardBeds.length) * 100) : 0;

      return {
        ward_id: ward.id,
        ward_name: ward.name,
        total_beds: wardBeds.length,
        occupied_beds: occupied,
        available_beds: available,
        occupancy_rate: rate,
      };
    });

    const overallOccupancyRate = totalBeds > 0 ? Math.round((totalOccupied / totalBeds) * 100) : 0;

    const bedOccupancy: BedOccupancyMetrics = {
      total_beds: totalBeds,
      total_occupied: totalOccupied,
      total_available: totalAvailable,
      overall_occupancy_rate: overallOccupancyRate,
      wards: wardStats,
    };

    // 2. Inventory Alerts
    const inventoryItems = await db('inventory_items')
      .where('is_deleted', false)
      .select('*');

    const alertList: InventoryAlertItem[] = [];
    let outOfStockCount = 0;
    let lowStockCount = 0;
    let expiredCount = 0;
    let nearExpiryCount = 0;

    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    for (const item of inventoryItems) {
      let alertType: InventoryAlertItem['alert_type'] | null = null;

      if (item.stock_qty <= 0) {
        alertType = 'out_of_stock';
        outOfStockCount++;
      } else if (item.stock_qty <= item.reorder_level) {
        alertType = 'low_stock';
        lowStockCount++;
      }

      if (item.expiry_date) {
        const exp = new Date(item.expiry_date);
        if (exp < now) {
          alertType = 'expired';
          expiredCount++;
        } else if (exp <= thirtyDaysFromNow && !alertType) {
          alertType = 'near_expiry';
          nearExpiryCount++;
        }
      }

      if (alertType) {
        alertList.push({
          id: item.id,
          item_code: item.item_code,
          name: item.name,
          unit: item.unit,
          stock_qty: item.stock_qty,
          reorder_level: item.reorder_level,
          expiry_date: item.expiry_date,
          alert_type: alertType,
        });
      }
    }

    const inventoryAlerts: InventoryAlertMetrics = {
      out_of_stock_count: outOfStockCount,
      low_stock_count: lowStockCount,
      expired_count: expiredCount,
      near_expiry_count: nearExpiryCount,
      alerts: alertList,
    };

    // 3. Revenue & Billing
    const invoices = await db('invoices')
      .where('is_deleted', false)
      .select('amount', 'payer_category', 'status');

    let totalBilled = 0;
    let cashRevenue = 0;
    let cbhiRevenue = 0;
    let feeWaiverAmount = 0;
    let unpaidCount = 0;
    let unpaidAmount = 0;
    let paidCount = 0;

    for (const inv of invoices) {
      const amt = Number(inv.amount) || 0;
      totalBilled += amt;
      const cat = (inv.payer_category || '').toLowerCase();

      if (inv.status === 'paid') {
        paidCount++;
        if (cat === 'cash') cashRevenue += amt;
        else if (cat === 'cbhi') cbhiRevenue += amt;
      } else {
        unpaidCount++;
        unpaidAmount += amt;
      }

      if (cat.includes('waiver')) {
        feeWaiverAmount += amt;
      }
    }

    const revenue: RevenuePayerMetrics = {
      total_billed: Math.round(totalBilled * 100) / 100,
      cash_revenue: Math.round(cashRevenue * 100) / 100,
      cbhi_revenue: Math.round(cbhiRevenue * 100) / 100,
      fee_waiver_amount: Math.round(feeWaiverAmount * 100) / 100,
      unpaid_invoices_count: unpaidCount,
      unpaid_amount: Math.round(unpaidAmount * 100) / 100,
      paid_invoices_count: paidCount,
    };

    // 4. Activity Volume
    const opdToday = await db('opd_visits').where('created_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const opdMonth = await db('opd_visits').where('created_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const admToday = await db('admissions').where('created_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const admMonth = await db('admissions').where('created_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const disToday = await db('admissions').whereNotNull('discharge_date').andWhere('discharge_date', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const disMonth = await db('admissions').whereNotNull('discharge_date').andWhere('discharge_date', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const labToday = await db('lab_orders').where('created_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const labMonth = await db('lab_orders').where('created_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const rxToday = await db('prescriptions').where('status', 'dispensed').andWhere('updated_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const rxMonth = await db('prescriptions').where('status', 'dispensed').andWhere('updated_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const refOutToday = await db('referrals').where('direction', 'out').andWhere('created_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const refOutMonth = await db('referrals').where('direction', 'out').andWhere('created_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const refInToday = await db('referrals').where('direction', 'in').andWhere('created_at', '>=', todayStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();
    const refInMonth = await db('referrals').where('direction', 'in').andWhere('created_at', '>=', monthStart).andWhere('is_deleted', false).count<{ count: string }>('id as count').first();

    const activity: ActivityVolumeMetrics = {
      today: {
        opd_visits: Number(opdToday?.count || 0),
        admissions: Number(admToday?.count || 0),
        discharges: Number(disToday?.count || 0),
        lab_orders: Number(labToday?.count || 0),
        prescriptions_dispensed: Number(rxToday?.count || 0),
        referrals_out: Number(refOutToday?.count || 0),
        referrals_in: Number(refInToday?.count || 0),
      },
      this_month: {
        opd_visits: Number(opdMonth?.count || 0),
        admissions: Number(admMonth?.count || 0),
        discharges: Number(disMonth?.count || 0),
        lab_orders: Number(labMonth?.count || 0),
        prescriptions_dispensed: Number(rxMonth?.count || 0),
        referrals_out: Number(refOutMonth?.count || 0),
        referrals_in: Number(refInMonth?.count || 0),
      },
    };

    return {
      generated_at: now.toISOString(),
      bed_occupancy: bedOccupancy,
      inventory_alerts: inventoryAlerts,
      revenue,
      activity,
    };
  },
};
