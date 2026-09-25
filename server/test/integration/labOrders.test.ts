import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Lab Orders API', () => {
  const app = createApp();
  let adminToken: string;
  let doctorToken: string;
  let labTechToken: string;
  let cashierToken: string;
  let visitId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    doctorToken = await signTestToken({ role: 'Doctor' });
    labTechToken = await signTestToken({ role: 'LabTechnician' });
    cashierToken = await signTestToken({ role: 'Cashier' });

    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Lab Test Patient' });

    const visit = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ patient_id: patient.body.id });
    visitId = visit.body.id;
  });

  it('creates a lab order with a sequential HMS-LAB id and status ordered', async () => {
    const year = new Date().getUTCFullYear();

    const created = await request(app)
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, test_type: 'MALARIA-RDT' });

    expect(created.status).toBe(201);
    expect(created.body.order_id).toMatch(new RegExp(`^HMS-LAB-${year}-\\d{5}$`));
    expect(created.body.status).toBe('ordered');
    expect(created.body.mrn).toBeDefined();
  });

  it('walks ordered -> sample_collected -> resulted, and rejects skipping/repeating a step', async () => {
    const created = await request(app)
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, test_type: 'RBS' });

    // Can't enter a result before the sample is collected.
    const tooEarly = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/result`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ result: '95 mg/dL' });
    expect(tooEarly.status).toBe(400);

    const collected = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/collect`)
      .set('Authorization', `Bearer ${labTechToken}`);
    expect(collected.status).toBe(200);
    expect(collected.body.status).toBe('sample_collected');

    const recollected = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/collect`)
      .set('Authorization', `Bearer ${labTechToken}`);
    expect(recollected.status).toBe(409);

    const resulted = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/result`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ result: '250 mg/dL', flagged: true });
    expect(resulted.status).toBe(200);
    expect(resulted.body.status).toBe('resulted');
    expect(resulted.body.flagged).toBe(true);

    const reresulted = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/result`)
      .set('Authorization', `Bearer ${labTechToken}`)
      .send({ result: 'should not apply' });
    expect(reresulted.status).toBe(409);
  });

  it('rejects each action from a role without the matching permission', async () => {
    const create = await request(app)
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ visit_id: visitId, test_type: 'HGB' });
    expect(create.status).toBe(403);

    const created = await request(app)
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ visit_id: visitId, test_type: 'HGB' });

    const collect = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/collect`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(collect.status).toBe(403);

    const result = await request(app)
      .patch(`/api/lab-orders/${created.body.id}/result`)
      .set('Authorization', `Bearer ${doctorToken}`) // Doctor lacks lab:result:enter
      .send({ result: 'x' });
    expect(result.status).toBe(403);
  });
});
