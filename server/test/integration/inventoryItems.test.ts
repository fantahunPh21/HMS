import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Inventory Items API', () => {
  const app = createApp();
  let adminToken: string;
  let pharmacistToken: string;
  let cashierToken: string;
  let lowStockItemId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    pharmacistToken = await signTestToken({ role: 'Pharmacist' });
    cashierToken = await signTestToken({ role: 'Cashier' });
  });

  it('lists and searches inventory items', async () => {
    const res = await request(app)
      .get('/api/inventory-items?q=Amoxicillin')
      .set('Authorization', `Bearer ${pharmacistToken}`);

    expect(res.status).toBe(200);
    expect(res.body.some((i: { item_code: string }) => i.item_code === 'DRUG-0001')).toBe(true);
  });

  it('adjust increases stock (restock) and rejects going negative', async () => {
    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0001')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    const item = before.body[0];

    const restocked = await request(app)
      .patch(`/api/inventory-items/${item.id}/adjust`)
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ delta: 50 });
    expect(restocked.status).toBe(200);
    expect(restocked.body.stock_qty).toBe(item.stock_qty + 50);

    const overCorrected = await request(app)
      .patch(`/api/inventory-items/${item.id}/adjust`)
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ delta: -(item.stock_qty + 50 + 1) });
    expect(overCorrected.status).toBe(400);
  });

  it('rejects adjust from a role without inventory:adjust', async () => {
    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0001')
      .set('Authorization', `Bearer ${pharmacistToken}`);

    const res = await request(app)
      .patch(`/api/inventory-items/${before.body[0].id}/adjust`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ delta: 1 });
    expect(res.status).toBe(403);
  });

  it('alerts include a low-stock item and exclude a healthy one', async () => {
    // No inventory "create" endpoint exists (guide step 6 scope) — drive an
    // existing seeded item below its reorder_level instead of creating a new one.
    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0002')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    const item = before.body[0];
    lowStockItemId = item.id;

    const dropBelowReorder = -(item.stock_qty - item.reorder_level + 1);
    await request(app)
      .patch(`/api/inventory-items/${lowStockItemId}/adjust`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ delta: dropBelowReorder });

    const alerts = await request(app)
      .get('/api/inventory-items/alerts')
      .set('Authorization', `Bearer ${pharmacistToken}`);

    expect(alerts.status).toBe(200);
    expect(alerts.body.some((i: { id: string }) => i.id === lowStockItemId)).toBe(true);

    const healthy = await request(app)
      .get('/api/inventory-items?q=DRUG-0003')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(alerts.body.some((i: { id: string }) => i.id === healthy.body[0].id)).toBe(false);
  });
});
