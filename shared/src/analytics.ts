export interface WardBedOccupancy {
  ward_id: string;
  ward_name: string;
  total_beds: number;
  occupied_beds: number;
  available_beds: number;
  occupancy_rate: number; // percentage 0-100
}

export interface BedOccupancyMetrics {
  total_beds: number;
  total_occupied: number;
  total_available: number;
  overall_occupancy_rate: number;
  wards: WardBedOccupancy[];
}

export interface InventoryAlertItem {
  id: string;
  item_code: string;
  name: string;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  expiry_date: string | null;
  alert_type: 'out_of_stock' | 'low_stock' | 'expired' | 'near_expiry';
}

export interface InventoryAlertMetrics {
  out_of_stock_count: number;
  low_stock_count: number;
  expired_count: number;
  near_expiry_count: number;
  alerts: InventoryAlertItem[];
}

export interface RevenuePayerMetrics {
  total_billed: number;
  cash_revenue: number;
  cbhi_revenue: number;
  fee_waiver_amount: number;
  unpaid_invoices_count: number;
  unpaid_amount: number;
  paid_invoices_count: number;
}

export interface ActivityVolumeMetrics {
  today: {
    opd_visits: number;
    admissions: number;
    discharges: number;
    lab_orders: number;
    prescriptions_dispensed: number;
    referrals_out: number;
    referrals_in: number;
  };
  this_month: {
    opd_visits: number;
    admissions: number;
    discharges: number;
    lab_orders: number;
    prescriptions_dispensed: number;
    referrals_out: number;
    referrals_in: number;
  };
}

export interface HospitalAnalyticsDashboard {
  generated_at: string;
  bed_occupancy: BedOccupancyMetrics;
  inventory_alerts: InventoryAlertMetrics;
  revenue: RevenuePayerMetrics;
  activity: ActivityVolumeMetrics;
}
