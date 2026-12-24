import { createPatient, type CreatePatientInput, type Patient } from '../api/patients';
import { checkInPatient, type CheckInInput } from '../api/opdVisits';
import type { AuthSession } from '../auth/AuthContext';
import { db, type LocalOpdVisit, type LocalPatient } from './db';
import { queueWrite } from './offlineWrite';

export const PENDING_MRN = 'Assigned after sync';

/** fetch() rejects with TypeError when the server cannot be reached; HTTP errors do not. */
const isNetworkFailure = (err: unknown) => err instanceof TypeError;

/** crypto.randomUUID is missing on plain-HTTP LAN addresses; getRandomValues is not. */
function newId(): string {
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16),
  );
}

export async function registerPatient(session: AuthSession, input: CreatePatientInput): Promise<Patient> {
  // The same ID goes online and offline, so a lost response cannot create a second record.
  const payload = { ...input, id: newId() };
  try {
    return await createPatient(session.token, payload);
  } catch (err) {
    if (!isNetworkFailure(err)) throw err;
  }
  const now = new Date().toISOString();
  const fullName =
    input.full_name ||
    [input.first_name, input.father_name, input.grandfather_name].filter(Boolean).join(' ');
  const local = {
    ...input,
    id: payload.id,
    mrn: null,
    full_name: fullName,
    payer_category: input.payer_category ?? 'cash',
    version: 1,
    is_deleted: false,
    created_at: now,
    updated_at: now,
  } as unknown as LocalPatient;
  await queueWrite('patients', 'create', payload.id, payload, async () => void (await db.patients.put(local)), session);
  return { ...local, mrn: PENDING_MRN } as Patient;
}

/** Returns 'queued' when the visit was saved on this device; its token number comes with sync. */
export async function checkIn(session: AuthSession, input: CheckInInput): Promise<'sent' | 'queued'> {
  const payload = { ...input, id: newId() };
  try {
    await checkInPatient(session.token, payload);
    return 'sent';
  } catch (err) {
    if (!isNetworkFailure(err)) throw err;
  }
  const now = new Date().toISOString();
  const local = {
    ...payload,
    visit_id: null,
    status: 'waiting',
    version: 1,
    is_deleted: false,
    created_at: now,
    updated_at: now,
  } as unknown as LocalOpdVisit;
  await queueWrite('opd_visits', 'create', payload.id, payload, async () => void (await db.opdVisits.put(local)), session);
  return 'queued';
}

/** Online results are cached so the same patients can be checked in during an outage. */
export async function findPatients(search: () => Promise<Patient[]>, term: string): Promise<Patient[]> {
  try {
    const found = await search();
    await db.patients.bulkPut(found);
    return found;
  } catch (err) {
    if (!isNetworkFailure(err)) throw err;
  }
  const needle = term.trim().toLowerCase();
  const local = await db.patients
    .filter((p) => [p.full_name, p.mrn, p.phone].some((v) => v?.toLowerCase().includes(needle)))
    .toArray();
  return local.map((p) => ({ ...p, mrn: p.mrn ?? PENDING_MRN }) as Patient);
}
