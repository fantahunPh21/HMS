import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Patients API', () => {
  const app = createApp();
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
  });

  it('creates a patient and allocates a sequential MRN', async () => {
    const year = new Date().getUTCFullYear();

    const first = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Almaz Getachew', sex: 'F', phone: '0911000000' });

    expect(first.status).toBe(201);
    expect(first.body.mrn).toMatch(new RegExp(`^HMS-MRN-${year}-\\d{5}-\\d$`));

    const second = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Beki Tesfaye' });

    expect(second.status).toBe(201);

    const firstSeq = Number(first.body.mrn.split('-').at(-2));
    const secondSeq = Number(second.body.mrn.split('-').at(-2));
    expect(secondSeq).toBe(firstSeq + 1);
  });

  it('finds a patient by exact MRN and by partial name', async () => {
    const created = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Chaltu Worku' });

    const byMrn = await request(app)
      .get(`/api/patients?mrn=${created.body.mrn}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byMrn.body).toHaveLength(1);
    expect(byMrn.body[0].id).toBe(created.body.id);

    const byName = await request(app)
      .get('/api/patients?name=chaltu')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byName.body.some((p: { id: string }) => p.id === created.body.id)).toBe(true);
  });

  it('updates a patient and bumps its version', async () => {
    const created = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Dawit Alemu' });

    const updated = await request(app)
      .patch(`/api/patients/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ phone: '0922333444' });

    expect(updated.status).toBe(200);
    expect(updated.body.phone).toBe('+251922333444');
    expect(updated.body.version).toBe(2);
  });

  it('rejects an unauthenticated request', async () => {
    const res = await request(app).get('/api/patients');
    expect(res.status).toBe(401);
  });

  it('rejects a role without patient:write on create', async () => {
    const labToken = await signTestToken({ role: 'LabTechnician', id: randomUUID() });

    const res = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${labToken}`)
      .send({ full_name: 'Should Fail' });

    expect(res.status).toBe(403);
  });
});
