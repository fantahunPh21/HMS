import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { PharmacyPage } from '../routes/PharmacyPage';
import * as inventoryApi from '../api/inventoryItems';
import * as prescriptionsApi from '../api/prescriptions';
import * as opdApi from '../api/opdVisits';
import type { InventoryItem } from '../api/inventoryItems';
import type { Prescription } from '../api/prescriptions';
import type { OpdVisit } from '../api/opdVisits';
import { db } from '../lib/db';

vi.mock('../api/inventoryItems');
vi.mock('../api/prescriptions');
vi.mock('../api/opdVisits');
vi.mock('../lib/syncEngine', () => ({ triggerSync: vi.fn() }));

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Pharma One', role: 'Pharmacist' };

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <PharmacyPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const LOW_STOCK_ITEM: InventoryItem = {
  id: 'i1',
  item_code: 'DRUG-0001',
  name: 'Amoxicillin 500mg',
  unit: 'capsule',
  stock_qty: 5,
  reorder_level: 50,
  expiry_date: null,
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const VISIT: OpdVisit = {
  id: 'v1',
  visit_id: 'HMS-OPD-2026-00001',
  patient_id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  department_id: null,
  status: 'completed',
  vitals: null,
  notes: null,
  diagnosis_code: null,
  created_by: 'staff-1',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const PENDING_RX: Prescription = {
  id: 'rx1',
  rx_id: 'HMS-RX-2026-00001',
  visit_id: 'v1',
  admission_id: null,
  items: [{ item_code: 'DRUG-0001', qty: 2, dose: '1 tab BID' }],
  dispensed_by: null,
  status: 'pending',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('PharmacyPage', () => {
  it('shows a low-stock alert', async () => {
    vi.mocked(inventoryApi.listAlerts).mockResolvedValue([LOW_STOCK_ITEM]);
    vi.mocked(inventoryApi.listInventory).mockResolvedValue([LOW_STOCK_ITEM]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([]);
    vi.mocked(prescriptionsApi.listPrescriptions).mockResolvedValue([]);

    renderWithProviders(['prescription:create', 'pharmacy:prescription:dispense', 'inventory:adjust']);

    expect(await screen.findByText(/DRUG-0001 — Amoxicillin 500mg: 5 in stock/)).toBeInTheDocument();
  });

  it('saves a prescription locally and queues it for sync, without calling the REST endpoint', async () => {
    vi.mocked(inventoryApi.listAlerts).mockResolvedValue([]);
    vi.mocked(inventoryApi.listInventory).mockResolvedValue([LOW_STOCK_ITEM]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([VISIT]);
    vi.mocked(prescriptionsApi.listPrescriptions).mockResolvedValue([]);

    renderWithProviders(['prescription:create', 'pharmacy:prescription:dispense']);
    const user = userEvent.setup();

    await screen.findByRole('option', { name: /Almaz Getachew/ }, { timeout: 5000 });
    await user.selectOptions(screen.getByLabelText('Visit'), 'v1');
    await screen.findByRole('option', { name: /Amoxicillin/ }, { timeout: 5000 });
    await user.selectOptions(screen.getByLabelText('Drug'), 'DRUG-0001');
    await user.type(screen.getByLabelText('Qty'), '2');
    await user.type(screen.getByLabelText('Dose'), '1 tab BID');
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    await user.click(screen.getByRole('button', { name: 'Submit prescription' }));

    expect(prescriptionsApi.createPrescription).not.toHaveBeenCalled();

    await waitFor(async () => {
      expect((await db.prescriptions.toArray())).toHaveLength(1);
    });
    const [localRx] = await db.prescriptions.toArray();
    expect(localRx).toMatchObject({
      visit_id: 'v1',
      rx_id: null,
      status: 'pending',
      items: [{ item_code: 'DRUG-0001', qty: 2, dose: '1 tab BID' }],
    });

    const [queued] = await db.syncQueue.toArray();
    expect(queued).toMatchObject({ table: 'prescriptions', action: 'create', status: 'pending' });
  }, 15000);


  it('dispenses a pending prescription locally and queues it for sync — shortages surface later, at sync time', async () => {
    vi.mocked(inventoryApi.listAlerts).mockResolvedValue([]);
    vi.mocked(inventoryApi.listInventory).mockResolvedValue([LOW_STOCK_ITEM]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([]);
    vi.mocked(prescriptionsApi.listPrescriptions).mockResolvedValue([PENDING_RX]);

    renderWithProviders(['prescription:create', 'pharmacy:prescription:dispense']);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Dispense' }));

    expect(prescriptionsApi.dispensePrescription).not.toHaveBeenCalled();

    await waitFor(async () => {
      expect((await db.syncQueue.toArray())).toHaveLength(1);
    });
    const [queued] = await db.syncQueue.toArray();
    expect(queued).toMatchObject({ table: 'prescriptions', action: 'dispense', recordId: 'rx1', status: 'pending' });

    const [localRx] = await db.prescriptions.toArray();
    expect(localRx).toMatchObject({ id: 'rx1', status: 'dispensed' });
  });

  it('hides intake/dispense sections without the matching permissions', async () => {
    vi.mocked(inventoryApi.listAlerts).mockResolvedValue([]);
    vi.mocked(inventoryApi.listInventory).mockResolvedValue([]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([]);
    vi.mocked(prescriptionsApi.listPrescriptions).mockResolvedValue([]);

    renderWithProviders([]);

    expect(screen.queryByLabelText('Visit')).not.toBeInTheDocument();
    expect(screen.queryByText('Pending prescriptions')).not.toBeInTheDocument();
  });
});
