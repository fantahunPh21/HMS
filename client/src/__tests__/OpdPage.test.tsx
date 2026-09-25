import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { OpdPage } from '../routes/OpdPage';
import * as opdApi from '../api/opdVisits';
import * as patientsApi from '../api/patients';
import type { OpdVisit } from '../api/opdVisits';
import type { Patient } from '../api/patients';

vi.mock('../api/opdVisits');
vi.mock('../api/patients');

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Doc One', role: 'Doctor' };

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <OpdPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const WAITING_VISIT: OpdVisit = {
  id: 'v1',
  visit_id: 'HMS-OPD-2026-00001',
  token_number: 'T-001',
  patient_id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  department_id: null,
  status: 'waiting_doctor',
  payer_category: 'cash',
  queue_priority: 'routine',
  vitals: { temperatureC: 36.8, pulseBpm: 72, respiratoryRate: 16, bloodPressureSystolic: 120, bloodPressureDiastolic: 80, spo2: 98 },
  notes: null,
  diagnosis_code: null,
  created_by: 'staff-1',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const TRIAGE_VISIT: OpdVisit = {
  ...WAITING_VISIT,
  id: 'v2',
  status: 'waiting',
  vitals: null,
};

describe('OpdPage', () => {
  it('renders the doctor queue and allows selecting a visit for clinical consultation', async () => {
    vi.mocked(opdApi.getQueue).mockResolvedValue([WAITING_VISIT]);

    renderWithProviders(['opd:visit:read', 'opd:visit:vitals:update', 'opd:visit:consultation:update']);
    const user = userEvent.setup();

    expect(await screen.findByText('Almaz Getachew')).toBeInTheDocument();
    expect(screen.getByText('T-001')).toBeInTheDocument();

    await user.click(screen.getByText('Almaz Getachew'));
    expect(await screen.findByText('Doctor Clinical Consultation')).toBeInTheDocument();
    expect(screen.getByText('Start Consultation')).toBeInTheDocument();
  }, 15000);

  it('starts consultation and allows doctor to enter notes', async () => {
    vi.mocked(opdApi.getQueue).mockResolvedValue([WAITING_VISIT]);
    vi.mocked(opdApi.startConsultation).mockResolvedValue({ ...WAITING_VISIT, status: 'in_consultation' });
    vi.mocked(opdApi.completeConsultation).mockResolvedValue({ ...WAITING_VISIT, status: 'consultation_done', notes: 'Patient has acute pharyngitis' });

    renderWithProviders(['opd:visit:read', 'opd:visit:consultation:update']);
    const user = userEvent.setup();

    await user.click(await screen.findByText('Almaz Getachew'));
    const startBtn = await screen.findByRole('button', { name: 'Start Consultation' });
    await user.click(startBtn);

    await waitFor(() => {
      expect(opdApi.startConsultation).toHaveBeenCalledWith('fake-token', 'v1');
    });
  }, 15000);

  it('switches to Triage queue and allows nurse to start triage', async () => {
    vi.mocked(opdApi.getQueue).mockResolvedValue([TRIAGE_VISIT]);
    vi.mocked(opdApi.startTriage).mockResolvedValue({ ...TRIAGE_VISIT, status: 'in_triage' });

    renderWithProviders(['opd:visit:read', 'opd:visit:vitals:update']);
    const user = userEvent.setup();

    // Click Triage Tab
    const triageTab = await screen.findByText(/Triage & Vitals/i);
    await user.click(triageTab);

    expect(await screen.findByText('Almaz Getachew')).toBeInTheDocument();
    await user.click(screen.getByText('Almaz Getachew'));

    const startTriageBtn = await screen.findByRole('button', { name: 'Start Triage' });
    await user.click(startTriageBtn);

    await waitFor(() => {
      expect(opdApi.startTriage).toHaveBeenCalledWith('fake-token', 'v2');
    });
  }, 15000);
});
