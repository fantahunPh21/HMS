/**
 * Pharmacy Module Types & Constants per docs/PHARMACY_MODULE_DESIGN.md
 * Covers Stores, Item Masters, Batches, SIV, Indents, GRN, and Expiry Management.
 */

export const STORE_TYPES = [
  'main_store',
  'opd_counter',
  'ipd_pharmacy',
  'ward_substore',
  'crash_cart',
  'quarantine',
] as const;

export type StoreType = (typeof STORE_TYPES)[number];

export interface PharmacyStore {
  id: string;
  code: string;
  name: string;
  store_type: StoreType;
  department_id?: string | null;
  is_cold_chain: boolean;
  is_active: boolean;
}

export const DOSAGE_FORMS = [
  'tablet',
  'capsule',
  'syrup',
  'suspension',
  'injection_vial',
  'injection_ampoule',
  'infusion_iv',
  'topical_ointment',
  'topical_cream',
  'eye_ear_drops',
  'inhaler',
  'suppository',
] as const;

export type DosageForm = (typeof DOSAGE_FORMS)[number];

export const STORAGE_CONDITIONS = [
  'room_temperature', // 15-25°C
  'cold_chain', // 2-8°C
  'frozen', // -20°C
  'protect_from_light',
] as const;

export type StorageCondition = (typeof STORAGE_CONDITIONS)[number];

export const ABC_CLASSES = ['A', 'B', 'C'] as const;
export type AbcClass = (typeof ABC_CLASSES)[number];

export const VED_CLASSES = ['V', 'E', 'D'] as const;
export type VedClass = (typeof VED_CLASSES)[number];

export const BATCH_STATUSES = [
  'quarantine',
  'available',
  'reserved',
  'blocked',
  'expired',
  'recalled',
  'disposed',
] as const;

export type BatchStatus = (typeof BATCH_STATUSES)[number];

export interface ItemBatch {
  id: string;
  item_code: string;
  batch_number: string;
  mfg_date?: string | null;
  expiry_date: string; // YYYY-MM-DD or MM/YYYY
  cost_price: number;
  selling_price: number;
  status: BatchStatus;
  barcode?: string | null;
}

export const EXPIRY_ALERT_BANDS = [
  'normal', // > 180 days
  'amber', // 90-180 days
  'orange', // 30-90 days
  'red', // < 30 days
  'expired', // <= 0 days
] as const;

export type ExpiryAlertBand = (typeof EXPIRY_ALERT_BANDS)[number];

export function getExpiryBand(expiryDateStr: string): { band: ExpiryAlertBand; daysRemaining: number } {
  const now = new Date();
  const expiry = new Date(expiryDateStr);
  const diffTime = expiry.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (daysRemaining <= 0) return { band: 'expired', daysRemaining };
  if (daysRemaining <= 30) return { band: 'red', daysRemaining };
  if (daysRemaining <= 90) return { band: 'orange', daysRemaining };
  if (daysRemaining <= 180) return { band: 'amber', daysRemaining };
  return { band: 'normal', daysRemaining };
}

/**
 * SIV (Stock Issue Voucher) and Indent Statuses
 */
export const INDENT_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'partially_issued',
  'fulfilled',
  'rejected',
] as const;

export type IndentStatus = (typeof INDENT_STATUSES)[number];

export const SIV_STATUSES = [
  'created',
  'in_transit',
  'partially_received',
  'received',
  'cancelled',
] as const;

export type SivStatus = (typeof SIV_STATUSES)[number];

export interface SivLineItem {
  item_code: string;
  batch_number: string;
  expiry_date: string;
  quantity_issued: number;
  quantity_received?: number;
  unit: string;
}

export const PURCHASE_ORDER_STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'partially_received',
  'completed',
  'cancelled',
] as const;

export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const GRN_STATUSES = [
  'quarantine',
  'inspected',
  'released',
  'rejected',
] as const;

export type GrnStatus = (typeof GRN_STATUSES)[number];

export const STOCK_TRANSACTION_TYPES = [
  'grn_receipt',
  'siv_issue',
  'siv_receipt',
  'dispense',
  'ward_consumption',
  'return_to_supplier',
  'return_to_store',
  'stock_adjustment',
  'disposal',
] as const;

export type StockTransactionType = (typeof STOCK_TRANSACTION_TYPES)[number];
