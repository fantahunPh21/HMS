import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { queueWrite } from '../offlineWrite';
import { triggerSync } from '../syncEngine';
import { apiRequest } from '../api';

vi.mock('../api', () => ({ apiRequest: vi.fn() }));

describe('offline write + sync engine', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset();
  });

  it('queuing a write creates a local record and a pending queue entry, with no network call', async () => {
    await queueWrite(
      'patients',
      'create',
      'p1',
      { full_name: 'Test Patient' },
      async () => {
        await db.patients.put({
          id: 'p1',
          mrn: null,
          full_name: 'Test Patient',
          date_of_birth: null,
          sex: null,
          kebele: null,
          woreda: null,
          phone: null,
          payer_category: null,
          version: 1,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        });
      },
      { staffId: 'S1' },
      // No token passed — proves the local write never depends on being
      // able to reach the network (guide Section 7).
    );

    const patient = await db.patients.get('p1');
    expect(patient).toMatchObject({ id: 'p1', mrn: null, full_name: 'Test Patient' });

    const queued = await db.syncQueue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ table: 'patients', action: 'create', recordId: 'p1', status: 'pending' });
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('triggerSync applies a successful push: removes the queue entry and patches the local record', async () => {
    await db.patients.put({
      id: 'p2',
      mrn: null,
      full_name: 'Sync Me',
      date_of_birth: null,
      sex: null,
      kebele: null,
      woreda: null,
      phone: null,
      payer_category: null,
      version: 1,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    await db.syncQueue.add({
      table: 'patients',
      action: 'create',
      recordId: 'p2',
      payload: { full_name: 'Sync Me' },
      queuedAt: '2026-01-01T00:00:00.000Z',
      status: 'pending',
      authorStaffId: 'S1',
    });

    vi.mocked(apiRequest).mockResolvedValue({
      results: [
        {
          table: 'patients',
          recordId: 'p2',
          status: 'applied',
          record: { id: 'p2', mrn: 'HMS-MRN-2026-00001' },
        },
      ],
    });

    await triggerSync({ token: 'fake-token', staffId: 'S1' });

    expect(apiRequest).toHaveBeenCalledWith('/api/sync', {
      method: 'POST',
      body: {
        entries: [{ table: 'patients', action: 'create', recordId: 'p2', payload: { full_name: 'Sync Me' }, authorStaffId: 'S1' }],
      },
      token: 'fake-token',
    });

    expect(await db.syncQueue.toArray()).toHaveLength(0);
    const patient = await db.patients.get('p2');
    expect(patient?.mrn).toBe('HMS-MRN-2026-00001');
  });

  it('triggerSync keeps and marks the entry on a conflict, without deleting it', async () => {
    await db.prescriptions.put({
      id: 'rx1',
      rx_id: 'HMS-RX-2026-00001',
      visit_id: 'v1',
      admission_id: null,
      items: [{ item_code: 'DRUG-0001', qty: 2, dose: '1 tab BID' }],
      dispensed_by: null,
      status: 'dispensed',
      version: 2,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    await db.syncQueue.add({
      table: 'prescriptions',
      action: 'dispense',
      recordId: 'rx1',
      payload: {},
      queuedAt: '2026-01-01T00:00:00.000Z',
      status: 'pending',
      authorStaffId: 'S1',
    });

    vi.mocked(apiRequest).mockResolvedValue({
      results: [
        {
          table: 'prescriptions',
          recordId: 'rx1',
          status: 'conflict',
          reason: 'This prescription has already been dispensed',
        },
      ],
    });

    await triggerSync({ token: 'fake-token', staffId: 'S1' });

    const queued = await db.syncQueue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      status: 'conflict',
      lastError: 'This prescription has already been dispensed',
    });
  });

  it('does nothing when the queue is empty', async () => {
    await triggerSync({ token: 'fake-token', staffId: 'S1' });
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('sends only the signed-in user\u2019s entries and holds anything that depends on another\u2019s', async () => {
    await db.syncQueue.clear();
    const entry = (recordId: string, authorStaffId: string, payload: unknown = {}) => ({
      table: 'prescriptions' as const,
      action: 'create' as const,
      recordId,
      payload,
      queuedAt: '2026-01-01T00:00:00.000Z',
      status: 'pending' as const,
      authorStaffId,
    });
    await db.syncQueue.bulkAdd([
      entry('a', 'OTHER'),
      entry('a', 'S1'),
      entry('b', 'S1', { visit_id: 'a' }),
      entry('c', 'S1'),
    ]);
    vi.mocked(apiRequest).mockResolvedValue({ results: [{ status: 'applied', recordId: 'c' }] });

    await triggerSync({ token: 'fake-token', staffId: 'S1' });

    expect(vi.mocked(apiRequest).mock.calls[0]![1]).toMatchObject({
      body: { entries: [{ recordId: 'c', authorStaffId: 'S1' }] },
    });
    expect((await db.syncQueue.toArray()).map((q) => q.recordId)).toEqual(['a', 'a', 'b']);
  });
});
