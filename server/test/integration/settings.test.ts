import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Settings API', () => {
  const app = createApp();
  let adminToken: string;
  let doctorToken: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    doctorToken = await signTestToken({ role: 'Doctor' });
  });

  it('retrieves current hospital settings for authenticated staff', async () => {
    const res = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      hospital_name: expect.any(String),
      hospital_subtitle: expect.any(String),
      facility_code: expect.any(String),
      currency_code: 'ETB',
    });
  });

  it('rejects settings update from non-admin role without settings:write', async () => {
    const res = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ hospital_name: 'Unauthorized Rename' });

    expect(res.status).toBe(403);
  });

  it('allows system administrator to update hospital settings and persists changes', async () => {
    const updatePayload = {
      hospital_name: 'Bishoftu Primary Hospital',
      hospital_subtitle: 'Oromia Health Bureau — Ethiopia',
      facility_code: 'F-ETH-OR-088',
      phone: '+251 11 433 1234',
      email: 'contact@bishoftuhospital.gov.et',
      address: 'Kebele 02, Bishoftu, Ethiopia',
      region: 'Oromia',
      woreda: 'Bishoftu',
      opd_consultation_fee: 120,
      receipt_header_text: 'Bishoftu Hospital Official Receipt',
      receipt_footer_text: 'Thank you for visiting Bishoftu Primary Hospital.',
      offline_sync_interval_seconds: 45,
    };

    const res = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(updatePayload);

    expect(res.status).toBe(200);
    expect(res.body.hospital_name).toBe('Bishoftu Primary Hospital');
    expect(res.body.facility_code).toBe('F-ETH-OR-088');
    expect(Number(res.body.opd_consultation_fee)).toBe(120);
    expect(res.body.receipt_footer_text).toBe('Thank you for visiting Bishoftu Primary Hospital.');

    // Verify subsequent GET returns the updated values
    const fetchRes = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body.hospital_name).toBe('Bishoftu Primary Hospital');
    expect(fetchRes.body.facility_code).toBe('F-ETH-OR-088');
  });
});
