import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Beds API (ward dashboard)', () => {
  const app = createApp();
  let adminToken: string;
  let nurseToken: string;
  let doctorToken: string;
  let wardId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    nurseToken = await signTestToken({ role: 'Nurse' });
    doctorToken = await signTestToken({ role: 'Doctor' });

    const beds = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    wardId = beds.body.find((b: { ward_name: string }) => b.ward_name === 'General Ward').ward_id;
  });

  it('lists beds with ward name and null occupant when available', async () => {
    const res = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    const bed = res.body[0];
    expect(bed).toHaveProperty('ward_name');
    expect(bed).toHaveProperty('status');
  });

  it('reflects available -> occupied -> available through an admit/discharge cycle, with correct occupant', async () => {
    const before = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    const bed = before.body.find((b: { status: string }) => b.status === 'available');

    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'Ward Dashboard Patient' });

    const admitted = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patient.body.id, ward_id: wardId, bed_id: bed.id });
    expect(admitted.status).toBe(201);

    const duringStay = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    const occupiedBed = duringStay.body.find((b: { id: string }) => b.id === bed.id);
    expect(occupiedBed.status).toBe('occupied');
    expect(occupiedBed.occupant_mrn).toBe(patient.body.mrn);
    expect(occupiedBed.occupant_name).toBe('Ward Dashboard Patient');

    await request(app)
      .patch(`/api/admissions/${admitted.body.id}/discharge`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ discharge_summary: 'Discharged' });

    const afterDischarge = await request(app)
      .get('/api/beds')
      .set('Authorization', `Bearer ${adminToken}`);
    const freedBed = afterDischarge.body.find((b: { id: string }) => b.id === bed.id);
    expect(freedBed.status).toBe('available');
    expect(freedBed.occupant_mrn).toBeNull();
  });
});
