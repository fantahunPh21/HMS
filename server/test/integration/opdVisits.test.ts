import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signTestToken } from './helpers.js';

describe('OPD Visits API', () => {
  const app = createApp();
  let adminToken: string;
  let nurseToken: string;
  let doctorToken: string;
  let cashierToken: string;
  let patientId: string;

  beforeAll(async () => {
    adminToken = await signTestToken();
    nurseToken = await signTestToken({ role: 'Nurse' });
    doctorToken = await signTestToken({ role: 'Doctor' });
    cashierToken = await signTestToken({ role: 'Cashier' });

    const patient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ full_name: 'OPD Test Patient' });
    patientId = patient.body.id;
  });

  it('checks in a patient with a sequential HMS-OPD id, in the waiting queue', async () => {
    const year = new Date().getUTCFullYear();

    const checkedIn = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId });

    expect(checkedIn.status).toBe(201);
    expect(checkedIn.body.visit_id).toMatch(new RegExp(`^HMS-OPD-${year}-\\d{5}$`));
    expect(checkedIn.body.status).toBe('waiting');
    expect(checkedIn.body.mrn).toBeDefined();

    const queue = await request(app)
      .get('/api/opd-visits?status=waiting')
      .set('Authorization', `Bearer ${nurseToken}`);
    expect(queue.body.some((v: { id: string }) => v.id === checkedIn.body.id)).toBe(true);
  });

  it('moves waiting -> waiting_doctor -> in_consultation -> consultation_done', async () => {
    const checkedIn = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId });

    const afterVitals = await request(app)
      .patch(`/api/opd-visits/${checkedIn.body.id}/vitals`)
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ temperatureC: 37.2, pulseBpm: 80 });

    expect(afterVitals.status).toBe(200);
    expect(afterVitals.body.status).toBe('waiting_doctor');
    expect(afterVitals.body.vitals).toMatchObject({ temperatureC: 37.2, pulseBpm: 80 });

    const started = await request(app)
      .patch(`/api/opd-visits/${checkedIn.body.id}/consultation/start`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(started.body.status).toBe('in_consultation');

    const afterConsultation = await request(app)
      .patch(`/api/opd-visits/${checkedIn.body.id}/consultation`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ notes: 'Uncomplicated URI', diagnosis_code: 'J06.9' });

    expect(afterConsultation.status).toBe(200);
    expect(afterConsultation.body.status).toBe('consultation_done');
    expect(afterConsultation.body.diagnosis_code).toBe('J06.9');
  });

  it('rejects check-in from a role without opd:visit:create', async () => {
    const res = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ patient_id: patientId });

    expect(res.status).toBe(403);
  });

  it('rejects a consultation update from a Nurse (Doctor-only permission)', async () => {
    const checkedIn = await request(app)
      .post('/api/opd-visits')
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ patient_id: patientId });

    const res = await request(app)
      .patch(`/api/opd-visits/${checkedIn.body.id}/consultation`)
      .set('Authorization', `Bearer ${nurseToken}`)
      .send({ notes: 'Should fail' });

    expect(res.status).toBe(403);
  });
});
