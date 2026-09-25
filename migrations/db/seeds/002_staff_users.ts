import type { Knex } from 'knex';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = (await scrypt(pin, salt, 64)) as Buffer;
  return `${salt.toString('hex')}:${derivedKey.toString('hex')}`;
}

export async function seed(knex: Knex): Promise<void> {
  const defaultPinHash = await hashPin('1111');

  const staffUsers = [
    {
      staff_id: 'ADMIN-01',
      name: 'System Administrator',
      role: 'SystemAdministrator',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'DOC-01',
      name: 'Dr. Abebe Bekele',
      role: 'Doctor',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'NURSE-01',
      name: 'Nurse Tigist Haile',
      role: 'Nurse',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'RECEP-01',
      name: 'Almaz Tadesse (Reception)',
      role: 'Reception',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'PHARM-01',
      name: 'Kaleb Yohannes (Pharmacist)',
      role: 'Pharmacist',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'LAB-01',
      name: 'Marta Desta (Lab Tech)',
      role: 'LabTechnician',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'CASH-01',
      name: 'Yonas Assefa (Cashier)',
      role: 'Cashier',
      active: true,
      pin_hash: defaultPinHash,
    },
    {
      staff_id: 'HMIS-01',
      name: 'Selamawit Kebede (HMIS)',
      role: 'HMISFocalPerson',
      active: true,
      pin_hash: defaultPinHash,
    },
  ];

  for (const user of staffUsers) {
    await knex('staff')
      .insert(user)
      .onConflict('staff_id')
      .merge();
  }

  console.log(`Seeded ${staffUsers.length} staff users with default PIN '1111'`);
}
