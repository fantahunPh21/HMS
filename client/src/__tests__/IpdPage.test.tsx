import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { IpdPage } from '../routes/IpdPage';
import * as admissionsApi from '../api/admissions';
import * as bedsApi from '../api/beds';
import * as patientsApi from '../api/patients';
import type { Admission } from '../api/admissions';
import type { Bed } from '../api/beds';
import type { Patient } from '../api/patients';

vi.mock('../api/admissions');
vi.mock('../api/beds');
vi.mock('../api/patients');

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Nurse One', role: 'Nurse' };

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <IpdPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const AVAILABLE_BED: Bed = {
  id: 'bed1',
  bed_id: 'WARD-BED-01',
  ward_id: 'ward1',
  ward_name: 'General Ward',
  status: 'available',
  admission_id: null,
  occupant_mrn: null,
  occupant_name: null,
};

const PATIENT: Patient = {
  id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  date_of_birth: null,
  sex: null,
  kebele: null,
  woreda: null,
  phone: null,
  payer_category: null,
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const ADMISSION: Admission = {
  id: 'adm1',
  admission_id: 'HMS-ADM-2026-00001',
  patient_id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  ward_id: 'ward1',
  ward_name: 'General Ward',
  bed_id: 'bed1',
  bed_code: 'WARD-BED-01',
  admit_date: '2026-01-01T00:00:00.000Z',
  discharge_date: null,
  discharge_summary: null,
  chart_entries: [],
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('IpdPage', () => {
  it('renders ward dashboard metrics and bed board', async () => {
    const occupiedBed: Bed = {
      id: 'bed2',
      bed_id: 'WARD-BED-02',
      ward_id: 'ward1',
      ward_name: 'General Ward',
      status: 'occupied',
      admission_id: 'adm1',
      occupant_mrn: 'HMS-MRN-2026-00001',
      occupant_name: 'Almaz Getachew',
    };
    const occupiedAdm: Admission = {
      ...ADMISSION,
      bed_id: 'bed2',
    };

    vi.mocked(bedsApi.listWard).mockResolvedValue([AVAILABLE_BED, occupiedBed]);
    vi.mocked(admissionsApi.listActiveAdmissions).mockResolvedValue([occupiedAdm]);
    vi.mocked(admissionsApi.listPendingAdmissionOrders).mockResolvedValue([]);

    renderWithProviders(['admission:create', 'admission:read', 'bed:read']);

    expect(await screen.findByText(/Ward & Bed Board/i)).toBeInTheDocument();
    expect(await screen.findByText(/WARD-BED-01/i)).toBeInTheDocument();
    expect(await screen.findByText(/WARD-BED-02/i)).toBeInTheDocument();
    expect(await screen.findByText('Almaz Getachew')).toBeInTheDocument();
  }, 15000);

  it('selects an occupied bed and charts bedside vitals', async () => {
    const occupiedBed: Bed = {
      id: 'bed1',
      bed_id: 'WARD-BED-01',
      ward_id: 'ward1',
      ward_name: 'General Ward',
      status: 'occupied',
      admission_id: 'adm1',
      occupant_mrn: 'HMS-MRN-2026-00001',
      occupant_name: 'Almaz Getachew',
    };
    vi.mocked(bedsApi.listWard).mockResolvedValue([occupiedBed]);
    vi.mocked(admissionsApi.listActiveAdmissions).mockResolvedValue([ADMISSION]);
    vi.mocked(admissionsApi.listPendingAdmissionOrders).mockResolvedValue([]);
    vi.mocked(admissionsApi.listInpatientMedOrders).mockResolvedValue([]);
    vi.mocked(admissionsApi.listMarAdministrations).mockResolvedValue([]);
    vi.mocked(admissionsApi.getDischargeClearance).mockResolvedValue({
      admission_id: 'adm1',
      can_discharge: true,
      pending_critical_lab_count: 0,
      pending_lab_orders_count: 0,
      undispensed_discharge_meds_count: 0,
      unsettled_balance: 0,
      is_financial_cleared: true,
      nurse_checklist_completed: true,
      blocking_reasons: [],
    });
    vi.mocked(admissionsApi.listWardHandovers).mockResolvedValue([]);
    vi.mocked(admissionsApi.getAdmissionTimeline).mockResolvedValue({
      vitals: [],
      nursingNotes: [],
      progressNotes: [],
      bedStays: [],
    });
    vi.mocked(admissionsApi.addVitalsObservation).mockResolvedValue({
      id: 'v-obs-1',
      admission_id: 'adm1',
      observed_at: '2026-01-01T00:00:00.000Z',
      recorded_at: '2026-01-01T00:00:00.000Z',
      recorded_by: 'STF-1',
      author_name: 'Nurse One',
      vitals: { temperatureC: 37.0, pulseBpm: 80 },
    });

    renderWithProviders(['admission:read', 'admission:chart:vitals', 'bed:read']);
    const user = userEvent.setup();

    const bedCard = await screen.findByText('Almaz Getachew');
    await user.click(bedCard);

    // Switch to Bedside Charting tab if needed or verify input
    const tempInput = await screen.findByPlaceholderText('37.0');
    await user.type(tempInput, '37');
    await user.type(screen.getByPlaceholderText('75'), '80');
    
    const saveBtn = screen.getByRole('button', { name: /Save Vitals Observation/i });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(admissionsApi.addVitalsObservation).toHaveBeenCalled();
    });
  }, 15000);

  it('hides order button for user without admission:order:create', async () => {
    vi.mocked(bedsApi.listWard).mockResolvedValue([AVAILABLE_BED]);
    vi.mocked(admissionsApi.listActiveAdmissions).mockResolvedValue([]);
    vi.mocked(admissionsApi.listPendingAdmissionOrders).mockResolvedValue([]);

    renderWithProviders(['admission:read', 'bed:read']);

    expect(await screen.findByText(/Ward & Bed Board/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\+ Doctor Admission Order/i })).not.toBeInTheDocument();
  }, 15000);
});
