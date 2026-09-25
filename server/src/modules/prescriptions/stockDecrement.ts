export interface DecrementRequest {
  item_code: string;
  qty?: number;
  quantity?: number;
}

export interface Shortage {
  item_code: string;
  requested: number;
  available: number;
}

export type DecrementResult =
  | { ok: true; decrements: Map<string, number> }
  | { ok: false; shortages: Shortage[] };

/**
 * Pure stock-decrement calculation — no DB access, per guide Section 9's
 * explicit call-out to unit test this. Requested quantities for the same
 * item_code across multiple lines are summed before checking availability.
 * Insufficient stock for *any* item rejects the whole batch (no partial
 * dispense) — the caller applies `decrements` inside one transaction.
 */
export function computeStockDecrements(
  items: DecrementRequest[],
  stockByCode: Map<string, number>,
): DecrementResult {
  const totalRequested = new Map<string, number>();
  for (const item of items) {
    const itemQty = Number(item.qty ?? item.quantity ?? 0);
    totalRequested.set(item.item_code, (totalRequested.get(item.item_code) ?? 0) + itemQty);
  }

  const shortages: Shortage[] = [];
  const decrements = new Map<string, number>();

  for (const [itemCode, requested] of totalRequested) {
    const available = stockByCode.get(itemCode) ?? 0;
    if (requested > available) {
      shortages.push({ item_code: itemCode, requested, available });
    } else {
      decrements.set(itemCode, available - requested);
    }
  }

  if (shortages.length > 0) {
    return { ok: false, shortages };
  }
  return { ok: true, decrements };
}
