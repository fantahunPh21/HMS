import { randomUUID } from 'node:crypto';
import { db } from '../../src/db/knex.js';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Invoices API', () => {
  const app = createApp();
  let adminToken: string;
  let doctorToken: string;
  let pharmacistToken: string;
  let cashierToken: string;
  let patientId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    doctorToken = await signTestToken({ role: 'Doctor' });
    pharmacistToken = await signTestToken({ role: 'Pharmacist' });
    cashierToken = await signTestToken({ role: 'Cashier' });

    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Billing Test Patient', payer_category: 'Cash' });
    patientId = patient.body.id;

    const visit = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ patient_id: patientId });

    const rx = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visit.body.id, items: [{ item_code: 'DRUG-0001', qty: 4, dose: '1 cap BID' }] });

    await request(app)
      .patch(`/api/prescriptions/${rx.body.id}/dispense`)
      .set('Authorization', `Bearer ${pharmacistToken}`);
  });

  it('draft reflects the consultation fee plus the dispensed prescription at its real unit_price', async () => {
    const draft = await request(app)
      .get(`/api/invoices/draft/${patientId}`)
      .set('Authorization', `Bearer ${cashierToken}`);

    expect(draft.status).toBe(200);
    expect(draft.body.payer_category).toBe('Cash');
    expect(draft.body.line_items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ description: 'General Outpatient Consultation', qty: 1, unit_price: 100 }),
        expect.objectContaining({ description: 'Amoxicillin 500mg', qty: 4, unit_price: 2.5 }),
      ]),
    );
  });

  it('creates an invoice with a server-computed amount, ignoring any client-sent total', async () => {
    const year = new Date().getUTCFullYear();

    const created = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        patient_id: patientId,
        payer_category: 'Cash',
        amount: 999999, // should be ignored — not part of CreateInvoiceInput
        line_items: [
          { description: 'OPD consultation', qty: 1, unit_price: 100 },
          { description: 'Amoxicillin 500mg', qty: 4, unit_price: 2.5 },
        ],
      });

    expect(created.status).toBe(201);
    expect(created.body.invoice_id).toMatch(new RegExp(`^HMS-INV-${year}-\\d{5}$`));
    expect(Number(created.body.amount)).toBe(110);
    expect(created.body.status).toBe('issued');
  });

  it('pays an invoice and rejects paying it twice', async () => {
    const created = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        patient_id: patientId,
        payer_category: 'Cash',
        line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
      });

    const paid = await request(app)
      .post(`/api/invoices/${created.body.id}/pay`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(paid.status).toBe(200);
    expect(paid.body.status).toBe('paid');

    const repaid = await request(app)
      .post(`/api/invoices/${created.body.id}/pay`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(repaid.status).toBe(409);
  });

  it('rejects create and pay from a role without the matching permission', async () => {
    const create = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        patient_id: patientId,
        line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
      });
    expect(create.status).toBe(403);

    const created = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        patient_id: patientId,
        line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
      });

    const pay = await request(app)
      .post(`/api/invoices/${created.body.id}/pay`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(pay.status).toBe(403);
  });

  it('allows an administrator to change the payment amount of an unpaid invoice', async () => {
    const created = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        patient_id: patientId,
        line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
      });

    expect(Number(created.body.amount)).toBe(100);

    // Doctor lacks billing:invoice:update
    const doctorAttempt = await request(app)
      .patch(`/api/invoices/${created.body.id}/amount`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ amount: 75, reason: 'Special doctor discount' });
    expect(doctorAttempt.status).toBe(403);

    // Admin updates amount
    const adminUpdate = await request(app)
      .patch(`/api/invoices/${created.body.id}/amount`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 75, reason: 'Special administrative discount' });
    expect(adminUpdate.status).toBe(200);
    expect(Number(adminUpdate.body.amount)).toBe(75);

    // Payment uses the updated amount
    const paid = await request(app)
      .post(`/api/invoices/${created.body.id}/pay`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(paid.status).toBe(200);
    expect(Number(paid.body.amount)).toBe(75);
    expect(paid.body.status).toBe('paid');

    // Cannot modify amount once already paid
    const changeAfterPaid = await request(app)
      .patch(`/api/invoices/${created.body.id}/amount`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 50 });
    expect(changeAfterPaid.status).toBe(409);
  });

  it('records a tender once, checks the reference and keeps insurance out of the takings', async () => {
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${cashierToken}`);
    await as(request(app).post('/api/invoices/shifts/open')).send({ opening_float: 100 });
    const invoice = async (amount: number) =>
      (
        await as(request(app).post('/api/invoices')).send({
          patient_id: patientId,
          line_items: [{ description: 'Fee', qty: 1, unit_price: amount }],
        })
      ).body;
    const pay = (id: string, amount: number, method: string, reference_number?: string) =>
      as(request(app).post('/api/invoices/pay')).send({
        patient_id: patientId,
        invoice_ids: [id],
        total_amount: amount,
        tendered_amount: amount,
        method,
        reference_number,
      });
    const shift = async () => (await as(request(app).get('/api/invoices/shifts/current'))).body;
    const before = await shift();

    const mobile = await invoice(50);
    expect((await pay(mobile.id, 50, 'telebirr')).status).toBe(409);
    const both = await Promise.all([pay(mobile.id, 50, 'telebirr', 'TB-1'), pay(mobile.id, 50, 'telebirr', 'TB-1')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const insured = await invoice(70);
    expect((await pay(insured.id, 70, 'insurance_receivable')).status).toBe(201);

    const after = await shift();
    expect(Number(after.total_collected_digital) - Number(before.total_collected_digital)).toBe(50);
    expect(Number(after.total_collected_cash) - Number(before.total_collected_cash)).toBe(0);
  });

  it('limits supervisor PIN guesses and refuses waivers on the one-step route', async () => {
    const [staff] = await db('staff')
      .insert({ staff_id: `T-${randomUUID().slice(0, 8)}`, name: 'Test Cashier', role: 'Cashier', pin_hash: 'x' })
      .returning('id');
    const cashier = await signTestToken({ role: 'Cashier', id: staff.id });
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${cashier}`);
    await as(request(app).post('/api/invoices/shifts/open')).send({ opening_float: 0 });
    const invoice = (
      await as(request(app).post('/api/invoices')).send({
        patient_id: patientId,
        payer_category: 'FeeWaiver',
        line_items: [{ description: 'Fee', qty: 1, unit_price: 90 }],
      })
    ).body;

    expect((await as(request(app).post(`/api/invoices/${invoice.id}/pay`))).status).toBe(409);

    const guess = () =>
      as(request(app).post('/api/invoices/pay')).send({
        patient_id: patientId,
        invoice_ids: [invoice.id],
        total_amount: 90,
        tendered_amount: 90,
        method: 'waiver_grant',
        waiver_reason: 'Test',
        supervisor_staff_id: 'NOBODY',
        supervisor_pin: '0000',
      });
    for (let i = 0; i < 10; i++) expect((await guess()).status).toBe(409);
    expect((await guess()).status).toBe(429);
  });
});
