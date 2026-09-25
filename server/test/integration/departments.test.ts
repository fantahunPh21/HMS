import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Departments API', () => {
  const app = createApp();
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
  });

  it('creates and lists departments', async () => {
    const created = await request(app)
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Emergency', type: 'OPD' });

    expect(created.status).toBe(201);

    const list = await request(app)
      .get('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(list.body.some((d: { id: string }) => d.id === created.body.id)).toBe(true);
  });

  it('rejects an invalid type', async () => {
    const res = await request(app)
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad Dept', type: 'NotAType' });

    expect(res.status).toBe(400);
  });
});
