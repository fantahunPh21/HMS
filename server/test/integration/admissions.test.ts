import { randomUUID } from 'node:crypto';
import { db } from '../../src/db/knex.js';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('Admissions API', () => {
  const app = createApp();
  let adminToken: string;
  let nurseToken: string;
  let doctorToken: string;
  let cashierToken: string;
  let wardId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    nurseToken = await signTestToken({ role: 'Nurse' });
    doctorToken = await signTestToken({ role: 'Doctor' });
    cashierToken = await signTestToken({ role: 'Cashier' });

    const beds = await request(app)
      .get('/api/beds')
      .set('Authorization', `Bearer ${adminToken}`);
    wardId = beds.body.find((b: { ward_name: string }) => b.ward_name === 'General Ward').ward_id;
  });

  // Each test gets its own bed, so tests never compete for the seeded ones.
  async function freeBed(): Promise<{ id: string; bed_id: string }> {
    const [bed] = await db('beds')
      .insert({ bed_id: `TEST-${randomUUID().slice(0, 8)}`, ward_id: wardId })
      .returning(['id', 'bed_id']);
    return bed;
  }

  async function newPatientId(): Promise<string> {
    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        full_name: 'Admission Test Patient',
        override_duplicate_reason: 'Separate test patients',
      });
    return patient.body.id;
  }

  it('admits a patient with a sequential HMS-ADM id and flips the bed to occupied', async () => {
    const year = new Date().getUTCFullYear();
    const bed = await freeBed();
    const patientId = await newPatientId();

    const admitted = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId, ward_id: wardId, bed_id: bed.id });

    expect(admitted.status).toBe(201);
    expect(admitted.body.admission_id).toMatch(new RegExp(`^HMS-ADM-${year}-\\d{5}$`));
    expect(admitted.body.bed_code).toBe(bed.bed_id);

    const wardList = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    const thisBed = wardList.body.find((b: { id: string }) => b.id === bed.id);
    expect(thisBed.status).toBe('occupied');
    expect(thisBed.occupant_mrn).toBeDefined();
  });

  it('rejects admitting a second patient to an already-occupied bed, leaving it unchanged', async () => {
    const bed = await freeBed();
    const firstPatient = await newPatientId();
    const secondPatient = await newPatientId();

    const first = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: firstPatient, ward_id: wardId, bed_id: bed.id });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: secondPatient, ward_id: wardId, bed_id: bed.id });
    expect(second.status).toBe(409);

    const wardList = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    const thisBed = wardList.body.find((b: { id: string }) => b.id === bed.id);
    expect(thisBed.occupant_mrn).toBe(first.body.mrn);
  });

  it('charts vitals and a rounds note, then discharges and frees the bed', async () => {
    const bed = await freeBed();
    const patientId = await newPatientId();

    const admitted = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId, ward_id: wardId, bed_id: bed.id });

    const vitals = await request(app)
      .post(`/api/admissions/${admitted.body.id}/vitals-observations`)
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ notes: 'Stable', vitals: { temperatureC: 37.1 } });
    expect(vitals.status).toBe(201);

    const rounds = await request(app)
      .post(`/api/admissions/${admitted.body.id}/progress-notes`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ assessment: 'Improving', plan: 'Continue current management' });
    expect(rounds.status).toBe(201);

    const discharged = await request(app)
      .patch(`/api/admissions/${admitted.body.id}/discharge`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ discharge_type: 'recovered', discharge_summary: 'Recovered, discharged home' });
    expect(discharged.status).toBe(200);
    expect(discharged.body.discharge_date).toBeDefined();

    const wardList = await request(app).get('/api/beds').set('Authorization', `Bearer ${adminToken}`);
    const thisBed = wardList.body.find((b: { id: string }) => b.id === bed.id);
    expect(thisBed.status).toBe('needs_cleaning');
    expect(thisBed.occupant_mrn).toBeNull();

    const rechart = await request(app)
      .post(`/api/admissions/${admitted.body.id}/vitals-observations`)
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ vitals: { temperatureC: 37 } });
    expect(rechart.status).toBe(409);

    const redischarge = await request(app)
      .patch(`/api/admissions/${admitted.body.id}/discharge`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ discharge_type: 'recovered', discharge_summary: 'Should also fail' });
    expect(redischarge.status).toBe(409);
  });

  it('rejects each action from a role without the matching permission', async () => {
    const bed = await freeBed();
    const patientId = await newPatientId();

    const admitAttempt = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ patient_id: patientId, ward_id: wardId, bed_id: bed.id });
    expect(admitAttempt.status).toBe(403);

    const admitted = await request(app)
      .post('/api/admissions')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId, ward_id: wardId, bed_id: bed.id });

    const roundsAttempt = await request(app)
      .post(`/api/admissions/${admitted.body.id}/progress-notes`)
      .set('Authorization', `Bearer ${nurseToken}`) // Nurse lacks admission:chart:rounds
      .send({ assessment: 'x', plan: 'Should fail' });
    expect(roundsAttempt.status).toBe(403);

    const dischargeAttempt = await request(app)
      .patch(`/api/admissions/${admitted.body.id}/discharge`)
      .set('Authorization', `Bearer ${nurseToken}`) // Nurse lacks admission:discharge
      .send({ discharge_summary: 'Should fail' });
    expect(dischargeAttempt.status).toBe(403);
  });
});
