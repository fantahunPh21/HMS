import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { LabPage } from '../routes/LabPage';
import * as labApi from '../api/labOrders';
import * as opdApi from '../api/opdVisits';
import * as instApi from '../api/labInstruments';
import type { LabOrder } from '../api/labOrders';
import type { OpdVisit } from '../api/opdVisits';

vi.mock('../api/labOrders');
vi.mock('../api/opdVisits');
vi.mock('../api/labInstruments');

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Lab Tech One', role: 'LabTechnician' };

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <LabPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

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

const ORDERED: LabOrder = {
  id: 'lab1',
  order_id: 'HMS-LAB-2026-00001',
  visit_id: 'v1',
  admission_id: null,
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  test_type: 'RBS',
  priority: 'routine',
  status: 'ordered',
  result: null,
  flagged: false,
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const COLLECTED: LabOrder = { ...ORDERED, id: 'lab2', order_id: 'HMS-LAB-2026-00002', status: 'sample_collected' };

describe('LabPage', () => {
  it('renders lab orders and allows viewing order actions', async () => {
    vi.mocked(labApi.listLabOrders).mockResolvedValue([ORDERED]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([VISIT]);
    vi.mocked(instApi.listInstruments).mockResolvedValue([]);
    vi.mocked(instApi.listTestMappings).mockResolvedValue([]);
    vi.mocked(instApi.listQcMaterials).mockResolvedValue([]);
    vi.mocked(instApi.listQcRuns).mockResolvedValue([]);
    vi.mocked(instApi.listMaintenanceLogs).mockResolvedValue([]);

    renderWithProviders(['lab:order:create', 'lab:order:read', 'lab:sample:collect', 'lab:result:enter']);
    const user = userEvent.setup();

    expect(await screen.findByText('HMS-LAB-2026-00001')).toBeInTheDocument();
    await user.click(screen.getByText('HMS-LAB-2026-00001'));

    expect(await screen.findByText('Mark Sample Collected in Lab')).toBeInTheDocument();
  });

  it('marks a sample collected for an ordered test', async () => {
    vi.mocked(labApi.listLabOrders).mockResolvedValue([ORDERED]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([]);
    vi.mocked(instApi.listInstruments).mockResolvedValue([]);
    vi.mocked(instApi.listTestMappings).mockResolvedValue([]);
    vi.mocked(instApi.listQcMaterials).mockResolvedValue([]);
    vi.mocked(instApi.listQcRuns).mockResolvedValue([]);
    vi.mocked(instApi.listMaintenanceLogs).mockResolvedValue([]);
    vi.mocked(labApi.collectSample).mockResolvedValue({ ...ORDERED, status: 'sample_collected' });

    renderWithProviders(['lab:order:create', 'lab:order:read', 'lab:sample:collect', 'lab:result:enter']);
    const user = userEvent.setup();

    await user.click(await screen.findByText('HMS-LAB-2026-00001'));
    const collectBtn = await screen.findByRole('button', { name: /Mark Sample Collected/i });
    await user.click(collectBtn);

    await waitFor(() => {
      expect(labApi.collectSample).toHaveBeenCalledWith('fake-token', 'lab1');
    });
  });

  it('enters result for a collected sample with auto-verification option', async () => {
    vi.mocked(labApi.listLabOrders).mockResolvedValue([COLLECTED]);
    vi.mocked(opdApi.getQueue).mockResolvedValue([]);
    vi.mocked(instApi.listInstruments).mockResolvedValue([]);
    vi.mocked(instApi.listTestMappings).mockResolvedValue([]);
    vi.mocked(instApi.listQcMaterials).mockResolvedValue([]);
    vi.mocked(instApi.listQcRuns).mockResolvedValue([]);
    vi.mocked(instApi.listMaintenanceLogs).mockResolvedValue([]);
    vi.mocked(labApi.enterResult).mockResolvedValue({ ...COLLECTED, status: 'resulted', result: '250 mg/dL', flagged: true });

    renderWithProviders(['lab:order:create', 'lab:order:read', 'lab:sample:collect', 'lab:result:enter']);
    const user = userEvent.setup();

    await user.click(await screen.findByText('HMS-LAB-2026-00002'));
    expect(await screen.findByText('Result Value')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('e.g. 13.8 or Positive');
    await user.type(input, '250 mg/dL');

    const saveBtn = screen.getByRole('button', { name: /Save Result & Run Auto-Verification/i });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(labApi.enterResult).toHaveBeenCalledWith(
        'fake-token',
        'lab2',
        expect.objectContaining({
          result: '250 mg/dL',
        }),
      );
    });
  });
});
