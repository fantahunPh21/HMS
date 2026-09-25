import { apiRequest } from '../lib/api';

export interface PharmacyStore {
  id: string;
  code: string;
  name: string;
  store_type: string;
  is_cold_chain: boolean;
  is_active: boolean;
}

export interface ItemBatch {
  id: string;
  item_code: string;
  item_name?: string;
  item_unit?: string;
  store_name?: string;
  batch_number: string;
  mfg_date?: string | null;
  expiry_date: string;
  cost_price: number;
  selling_price: number;
  status: string;
  stock_qty: number;
  store_id: string;
  expiry_band: 'normal' | 'amber' | 'orange' | 'red' | 'expired';
  days_remaining: number;
}

export interface ExpiryDashboardSummary {
  total_batches: number;
  normal: number;
  amber_180d: number;
  orange_90d: number;
  red_30d: number;
  expired: number;
  total_value_at_risk: number;
}

export interface ExpiryDashboardData {
  summary: ExpiryDashboardSummary;
  batches: ItemBatch[];
}

export interface Indent {
  id: string;
  indent_number: string;
  source_store_id: string;
  source_store_name?: string;
  destination_store_id: string;
  destination_store_name?: string;
  status: 'draft' | 'submitted' | 'approved' | 'partially_issued' | 'fulfilled' | 'rejected';
  priority: 'routine' | 'urgent' | 'stat';
  items: Array<{
    item_code: string;
    requested_qty: number;
    approved_qty?: number;
    unit: string;
  }>;
  notes?: string | null;
  requested_by_name?: string | null;
  created_at: string;
}

export interface StockIssueVoucher {
  id: string;
  siv_number: string;
  indent_id?: string | null;
  from_store_id: string;
  from_store_name?: string;
  to_store_id: string;
  to_store_name?: string;
  status: 'created' | 'in_transit' | 'partially_received' | 'received' | 'cancelled';
  lines: Array<{
    item_code: string;
    batch_number: string;
    expiry_date: string;
    quantity_issued: number;
    quantity_received?: number;
    unit: string;
  }>;
  remarks?: string | null;
  issued_by_name?: string | null;
  received_by_name?: string | null;
  issued_at?: string | null;
  received_at?: string | null;
  created_at: string;
}

export async function getPharmacyStores(token?: string): Promise<PharmacyStore[]> {
  return apiRequest<PharmacyStore[]>('/api/pharmacy/stores', { token });
}

export async function getBatches(token?: string, itemCode?: string): Promise<ItemBatch[]> {
  const url = itemCode ? `/api/pharmacy/batches?item_code=${encodeURIComponent(itemCode)}` : '/api/pharmacy/batches';
  return apiRequest<ItemBatch[]>(url, { token });
}

export async function getExpiryDashboard(token?: string): Promise<ExpiryDashboardData> {
  return apiRequest<ExpiryDashboardData>('/api/pharmacy/expiry-dashboard', { token });
}

export async function getIndents(token?: string, status?: string): Promise<Indent[]> {
  const url = status ? `/api/pharmacy/indents?status=${encodeURIComponent(status)}` : '/api/pharmacy/indents';
  return apiRequest<Indent[]>(url, { token });
}

export async function createIndent(
  token: string,
  input: {
    source_store_id: string;
    destination_store_id?: string;
    priority?: 'routine' | 'urgent' | 'stat';
    items: Array<{ item_code: string; requested_qty: number; unit: string }>;
    notes?: string;
  },
): Promise<Indent> {
  return apiRequest<Indent>('/api/pharmacy/indents', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function getSivs(token?: string, status?: string): Promise<StockIssueVoucher[]> {
  const url = status ? `/api/pharmacy/siv?status=${encodeURIComponent(status)}` : '/api/pharmacy/siv';
  return apiRequest<StockIssueVoucher[]>(url, { token });
}

export async function createSiv(
  token: string,
  input: {
    indent_id?: string;
    from_store_id: string;
    to_store_id: string;
    lines: Array<{
      item_code: string;
      batch_number: string;
      expiry_date: string;
      quantity_issued: number;
      unit: string;
    }>;
    remarks?: string;
  },
): Promise<StockIssueVoucher> {
  return apiRequest<StockIssueVoucher>('/api/pharmacy/siv', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function receiveSiv(token: string, id: string): Promise<StockIssueVoucher> {
  return apiRequest<StockIssueVoucher>(`/api/pharmacy/siv/${id}/receive`, {
    method: 'PATCH',
    token,
  });
}

