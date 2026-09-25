import knexFactory from 'knex';
import { hashPin } from './src/modules/auth/pin.js';

const db = knexFactory({ client: 'pg', connection: process.env.DATABASE_URL });

const nursePin = await hashPin('1111');
const doctorPin = await hashPin('2222');

await db('staff')
  .insert([
    { staff_id: 'NURSE-1', name: 'Manual Test Nurse', role: 'Nurse', pin_hash: nursePin },
    { staff_id: 'DOCTOR-1', name: 'Manual Test Doctor', role: 'Doctor', pin_hash: doctorPin },
    { staff_id: 'ADMIN-1', name: 'Manual Test Admin', role: 'SystemAdministrator', pin_hash: doctorPin },
  ])
  .onConflict('staff_id')
  .merge();

console.log('Bootstrapped NURSE-1/1111 and DOCTOR-1/2222');
await db.destroy();
