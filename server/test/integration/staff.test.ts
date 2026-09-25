import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Staff API', () => {
  const app = createApp();
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
  });

  it('creates and lists staff', async () => {
    const created = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ staff_id: `EMP-${Date.now()}`, name: 'Sara Mekonnen', role: 'Nurse' });

    expect(created.status).toBe(201);
    expect(created.body.role).toBe('Nurse');

    const list = await request(app)
      .get('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(list.status).toBe(200);
    expect(list.body.some((s: { id: string }) => s.id === created.body.id)).toBe(true);
  });

  it('rejects an invalid role', async () => {
    const res = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ staff_id: `EMP-${Date.now()}`, name: 'Bad Role', role: 'NotARole' });

    expect(res.status).toBe(400);
  });

  it('never returns pin_hash, on create or on fetch', async () => {
    const created = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ staff_id: `EMP-PIN-${Date.now()}`, name: 'Has A Pin', role: 'Cashier', pin: '9999' });

    expect(created.status).toBe(201);
    expect(created.body).not.toHaveProperty('pin_hash');

    const fetched = await request(app)
      .get(`/api/staff/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(fetched.status).toBe(200);
    expect(fetched.body).not.toHaveProperty('pin_hash');
  });
});
