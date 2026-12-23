import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Auth API', () => {
  const app = createApp();
  let adminToken: string;
  const staffId = `LOGIN-TEST-${Date.now()}`;

  beforeAll(async () => {
    adminToken = await signTestToken();

    const created = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ staff_id: staffId, name: 'Login Test Nurse', role: 'Nurse', pin: '4242' });

    expect(created.status).toBe(201);
  });

  it('logs in with the correct staff_id and PIN, returning a usable token', async () => {
    const res = await request(app).post('/api/auth/login').send({ staff_id: staffId, pin: '4242' });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.staff).toMatchObject({ staffId, name: 'Login Test Nurse', role: 'Nurse' });

    // Nurse doesn't have patient:write (see shared/src/permissions.ts), so
    // exercise the token against a permission Nurse *does* have instead.
    const listAdmissions = await request(app)
      .get('/api/admissions')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(listAdmissions.status).toBe(200);
  });

  it('rejects the wrong PIN', async () => {
    const res = await request(app).post('/api/auth/login').send({ staff_id: staffId, pin: '0000' });
    expect(res.status).toBe(401);
  });

  it('rejects an unknown staff_id', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ staff_id: 'NO-SUCH-STAFF', pin: '4242' });
    expect(res.status).toBe(401);
  });

  it('rejects a staff member with no PIN set', async () => {
    const noPinStaffId = `NO-PIN-${Date.now()}`;
    await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ staff_id: noPinStaffId, name: 'No Pin Staff', role: 'Reception' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ staff_id: noPinStaffId, pin: 'anything' });
    expect(res.status).toBe(401);
  });
});
