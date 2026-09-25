import { apiRequest } from '../lib/api';

/** Matches server/src/modules/inventoryItems/service.ts's rows exactly. */
export interface InventoryItem {
  id: string;
  item_code: string;
  name: string;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  expiry_date: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export async function listInventory(token: string, q?: string): Promise<InventoryItem[]> {
  const params = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiRequest<InventoryItem[]>(`/api/inventory-items${params}`, { token });
}

export async function listAlerts(token: string): Promise<InventoryItem[]> {
  return apiRequest<InventoryItem[]>('/api/inventory-items/alerts', { token });
}

export async function adjustStock(token: string, id: string, delta: number): Promise<InventoryItem> {
  return apiRequest<InventoryItem>(`/api/inventory-items/${id}/adjust`, {
    method: 'PATCH',
    body: { delta },
    token,
  });
}
