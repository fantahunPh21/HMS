import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Prescriptions API', () => {
  const app = createApp();
  let adminToken: string;
  let doctorToken: string;
  let pharmacistToken: string;
  let cashierToken: string;
  let visitId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    doctorToken = await signTestToken({ role: 'Doctor' });
    pharmacistToken = await signTestToken({ role: 'Pharmacist' });
    cashierToken = await signTestToken({ role: 'Cashier' });

    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Rx Test Patient' });

    const visit = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ patient_id: patient.body.id });
    visitId = visit.body.id;
  });

  it('creates a prescription with a sequential HMS-RX id, and rejects an unknown item_code', async () => {
    const year = new Date().getUTCFullYear();

    const rejected = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'NOT-REAL', qty: 1, dose: '1 tab' }] });
    expect(rejected.status).toBe(400);

    // Seed a real item via a direct DB-agnostic path: reuse the seeded drug from migrations seed data.
    const created = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'DRUG-0001', qty: 2, dose: '1 tab BID' }] });

    expect(created.status).toBe(201);
    expect(created.body.rx_id).toMatch(new RegExp(`^HMS-RX-${year}-\\d{5}$`));
    expect(created.body.status).toBe('pending');
  });

  it('dispenses a prescription and decrements stock; rejects dispensing it twice', async () => {
    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0002')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    const stockBefore = before.body[0].stock_qty as number;

    const created = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'DRUG-0002', qty: 3, dose: '1 tab OD' }] });

    const dispensed = await request(app)
      .patch(`/api/prescriptions/${created.body.id}/dispense`)
      .set('Authorization', `Bearer ${pharmacistToken}`);

    expect(dispensed.status).toBe(200);
    expect(dispensed.body.status).toBe('dispensed');

    const after = await request(app)
      .get('/api/inventory-items?q=DRUG-0002')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(after.body[0].stock_qty).toBe(stockBefore - 3);

    const redispensed = await request(app)
      .patch(`/api/prescriptions/${created.body.id}/dispense`)
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(redispensed.status).toBe(409);
  });

  it('rejects dispensing with insufficient stock and leaves stock unchanged', async () => {
    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0003')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    const stockBefore = before.body[0].stock_qty as number;

    const created = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        visit_id: visitId,
        items: [{ item_code: 'DRUG-0003', qty: stockBefore + 1000, dose: '1 sachet' }],
      });

    const dispensed = await request(app)
      .patch(`/api/prescriptions/${created.body.id}/dispense`)
      .set('Authorization', `Bearer ${pharmacistToken}`);

    expect(dispensed.status).toBe(400);
    expect(dispensed.body.shortages[0]).toMatchObject({ item_code: 'DRUG-0003' });

    const after = await request(app)
      .get('/api/inventory-items?q=DRUG-0003')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(after.body[0].stock_qty).toBe(stockBefore);
  });

  it('rejects intake and dispense from roles without the matching permission', async () => {
    const intake = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'DRUG-0001', qty: 1, dose: '1 tab' }] });
    expect(intake.status).toBe(403);

    const created = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'DRUG-0001', qty: 1, dose: '1 tab' }] });

    const dispense = await request(app)
      .patch(`/api/prescriptions/${created.body.id}/dispense`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(dispense.status).toBe(403);
  });

  it('deducts stock once when the same prescription is dispensed concurrently', async () => {
    const stock = async () =>
      (
        await request(app)
          .get('/api/inventory-items?q=DRUG-0002')
          .set('Authorization', `Bearer ${pharmacistToken}`)
      ).body[0].stock_qty as number;

    const created = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, items: [{ item_code: 'DRUG-0002', qty: 1, dose: '1 tab OD' }] });
    const before = await stock();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .patch(`/api/prescriptions/${created.body.id}/dispense`)
          .set('Authorization', `Bearer ${pharmacistToken}`),
      ),
    );

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await stock()).toBe(before - 1);
  });
});
