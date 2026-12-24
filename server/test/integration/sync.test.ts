import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Sync API', () => {
  const app = createApp();
  let adminToken: string;
  let doctorToken: string;
  let pharmacistToken: string;
  let cashierToken: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    doctorToken = await signTestToken({ role: 'Doctor' });
    pharmacistToken = await signTestToken({ role: 'Pharmacist' });
    cashierToken = await signTestToken({ role: 'Cashier' });
  });

  it('creates a patient via sync with the client-supplied id, and is idempotent on retry', async () => {
    const clientId = randomUUID();
    const entry = {
      table: 'patients',
      action: 'create',
      recordId: clientId,
      payload: { full_name: 'Sync Test Patient' },
    };

    const first = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entries: [entry] });

    expect(first.status).toBe(200);
    expect(first.body.results[0]).toMatchObject({ status: 'applied', recordId: clientId });
    expect(first.body.results[0].record.id).toBe(clientId);
    expect(first.body.results[0].record.mrn).toMatch(/^HMS-MRN-\d{4}-\d{5}-\d$/);

    // Retried after a dropped connection — same id, must not error or duplicate.
    const retry = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entries: [entry] });

    expect(retry.status).toBe(200);
    expect(retry.body.results[0]).toMatchObject({ status: 'applied', recordId: clientId });
    expect(retry.body.results[0].record.mrn).toBe(first.body.results[0].record.mrn);
  });

  it('checks in a patient, records vitals, and completes a consultation via sync', async () => {
    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Sync OPD Patient' });

    const visitId = randomUUID();
    const checkIn = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        entries: [
          {
            table: 'opd_visits',
            action: 'create',
            recordId: visitId,
            payload: { patient_id: patient.body.id },
          },
        ],
      });
    expect(checkIn.body.results[0].status).toBe('applied');
    expect(checkIn.body.results[0].record.status).toBe('waiting');

    const vitals = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        entries: [
          { table: 'opd_visits', action: 'vitals', recordId: visitId, payload: { temperatureC: 37.5 } },
        ],
      });
    expect(vitals.body.results[0].status).toBe('applied');
    expect(vitals.body.results[0].record.status).toBe('waiting_doctor');

    const consultation = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        entries: [
          {
            table: 'opd_visits',
            action: 'consultation',
            recordId: visitId,
            payload: { notes: 'Synced note', diagnosis_code: 'J06.9' },
          },
        ],
      });
    expect(consultation.body.results[0].status).toBe('applied');
    expect(consultation.body.results[0].record.status).toBe('consultation_done');
  });

  it('flags a double-dispense conflict across two sync pushes and only decrements stock once', async () => {
    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Sync Dispense Patient' });
    const visit = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ patient_id: patient.body.id });

    const before = await request(app)
      .get('/api/inventory-items?q=DRUG-0001')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    const stockBefore = before.body[0].stock_qty as number;

    const rxId = randomUUID();
    await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        entries: [
          {
            table: 'prescriptions',
            action: 'create',
            recordId: rxId,
            payload: {
              visit_id: visit.body.id,
              items: [{ item_code: 'DRUG-0001', qty: 2, dose: '1 cap BID' }],
            },
          },
        ],
      });

    const dispenseEntry = { table: 'prescriptions', action: 'dispense', recordId: rxId, payload: {} };

    // "Device A" and "Device B" both dispensed offline before either synced.
    const firstDispense = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ entries: [dispenseEntry] });
    expect(firstDispense.body.results[0].status).toBe('applied');

    const secondDispense = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ entries: [dispenseEntry] });
    expect(secondDispense.body.results[0].status).toBe('conflict');

    const after = await request(app)
      .get('/api/inventory-items?q=DRUG-0001')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(after.body[0].stock_qty).toBe(stockBefore - 2);
  });

  it('flags a double-pay conflict across two sync pushes', async () => {
    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Sync Invoice Patient' });

    const invoiceId = randomUUID();
    await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        entries: [
          {
            table: 'invoices',
            action: 'create',
            recordId: invoiceId,
            payload: {
              patient_id: patient.body.id,
              line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
            },
          },
        ],
      });

    const payEntry = { table: 'invoices', action: 'pay', recordId: invoiceId, payload: {} };

    const firstPay = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ entries: [payEntry] });
    expect(firstPay.body.results[0].status).toBe('applied');

    const secondPay = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ entries: [payEntry] });
    expect(secondPay.body.results[0].status).toBe('conflict');
  });

  it('rejects a per-entry action the role lacks permission for, without failing the whole batch', async () => {
    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Sync Permission Patient' });

    const res = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${cashierToken}`) // Cashier lacks opd:visit:create
      .send({
        entries: [
          {
            table: 'opd_visits',
            action: 'create',
            recordId: randomUUID(),
            payload: { patient_id: patient.body.id },
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.results[0].status).toBe('rejected');
  });

  it('rejects an unknown table/action combination', async () => {
    const res = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entries: [{ table: 'patients', action: 'delete', recordId: randomUUID(), payload: {} }],
      });

    expect(res.status).toBe(200);
    expect(res.body.results[0]).toMatchObject({ status: 'rejected' });
  });

  it('rejects the whole request without a valid token', async () => {
    const res = await request(app)
      .post('/api/sync')
      .send({ entries: [{ table: 'patients', action: 'create', recordId: randomUUID(), payload: {} }] });
    expect(res.status).toBe(401);
  });

  it('refuses a batch queued by a different staff member', async () => {
    const recordId = randomUUID();
    const res = await request(app)
      .post('/api/sync')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entries: [
          {
            table: 'patients',
            action: 'create',
            recordId,
            payload: { full_name: 'Wrong Author Patient' },
            authorStaffId: 'SOMEONE-ELSE',
          },
        ],
      });

    expect(res.status).toBe(409);
  });
});
