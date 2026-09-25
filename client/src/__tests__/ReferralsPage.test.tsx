import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { ReferralsPage } from '../routes/ReferralsPage';
import * as referralsApi from '../api/referrals';
import * as patientsApi from '../api/patients';
import type { Referral } from '../api/referrals';
import type { Patient } from '../api/patients';

vi.mock('../api/referrals');
vi.mock('../api/patients');

const session: AuthSession = {
  token: 'fake-token',
  staffId: 'DOC-1',
  name: 'Dr. Abebe',
  role: 'Doctor',
};

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <ReferralsPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const SAMPLE_PATIENT: Patient = {
  id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  date_of_birth: '1990-01-01',
  sex: 'Female',
  kebele: '01',
  woreda: 'Bole',
  phone: '0911223344',
  payer_category: 'Cash',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_REFERRAL: Referral = {
  id: 'ref-1',
  referral_id: 'HMS-REF-2026-00001',
  patient_id: 'p1',
  patient_mrn: 'HMS-MRN-2026-00001',
  patient_name: 'Almaz Getachew',
  direction: 'out',
  facility: 'Tikur Anbessa Specialized Hospital (TASH)',
  reason: 'Neurosurgery evaluation',
  status: 'open',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('ReferralsPage', () => {
  it('renders the referrals queue', async () => {
    vi.mocked(referralsApi.listReferrals).mockResolvedValue([SAMPLE_REFERRAL]);

    renderWithProviders(['referral:read', 'referral:create', 'referral:update']);

    expect(await screen.findByText(/HMS-REF-2026-00001/)).toBeInTheDocument();
    expect(screen.getByText(/Tikur Anbessa Specialized Hospital/)).toBeInTheDocument();
  });

  it('creates an outbound referral for a patient', async () => {
    vi.mocked(referralsApi.listReferrals).mockResolvedValue([]);
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([SAMPLE_PATIENT]);
    vi.mocked(referralsApi.createReferral).mockResolvedValue(SAMPLE_REFERRAL);

    renderWithProviders(['referral:read', 'referral:create', 'referral:update']);
    const user = userEvent.setup();

    // Outbound is the default direction.
    const searchInput = screen.getByLabelText('Find patient (name or MRN)');
    await user.type(searchInput, 'Almaz');

    const patientBtn = await screen.findByRole('button', { name: /Almaz Getachew/ });
    await user.click(patientBtn);

    await user.type(screen.getByLabelText('Receiving Facility'), 'St. Pauls Hospital');
    await user.type(screen.getByLabelText('Reason / Indication'), 'CT Scan required');
    await user.type(screen.getByLabelText('Clinical Summary / Treatments Given'), 'Vitals stable');

    await user.click(screen.getByRole('button', { name: 'Create Outbound Referral' }));

    await waitFor(() => {
      expect(referralsApi.createReferral).toHaveBeenCalledWith('fake-token', {
        patient_id: 'p1',
        direction: 'out',
        facility: 'St. Pauls Hospital',
        reason: 'CT Scan required | Clinical Summary: Vitals stable',
      });
    });
  });

  it('logs an inbound referral intake', async () => {
    vi.mocked(referralsApi.listReferrals).mockResolvedValue([]);
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([SAMPLE_PATIENT]);
    vi.mocked(referralsApi.createReferral).mockResolvedValue({
      ...SAMPLE_REFERRAL,
      direction: 'in',
      facility: 'Bishoftu Health Center',
    });

    renderWithProviders(['referral:read', 'referral:create']);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Inbound' }));

    const searchInput = screen.getByLabelText('Find patient (name or MRN)');
    await user.type(searchInput, 'Almaz');

    const patientBtn = await screen.findByRole('button', { name: /Almaz Getachew/ });
    await user.click(patientBtn);

    await user.type(screen.getByLabelText('Originating Facility'), 'Bishoftu Health Center');
    await user.type(screen.getByLabelText('Reason / Transfer Notes'), 'Severe pneumonia');

    await user.click(screen.getByRole('button', { name: 'Log Inbound Referral' }));

    await waitFor(() => {
      expect(referralsApi.createReferral).toHaveBeenCalledWith('fake-token', {
        patient_id: 'p1',
        direction: 'in',
        facility: 'Bishoftu Health Center',
        reason: 'Severe pneumonia',
      });
    });
  });

  it('selects a referral and marks it completed', async () => {
    vi.mocked(referralsApi.listReferrals).mockResolvedValue([SAMPLE_REFERRAL]);
    vi.mocked(referralsApi.updateReferralStatus).mockResolvedValue({
      ...SAMPLE_REFERRAL,
      status: 'completed',
    });

    renderWithProviders(['referral:read', 'referral:create', 'referral:update']);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /HMS-REF-2026-00001/ }));

    const completeBtn = await screen.findByRole('button', { name: 'Mark Completed' });
    await user.click(completeBtn);

    await waitFor(() => {
      expect(referralsApi.updateReferralStatus).toHaveBeenCalledWith('fake-token', 'ref-1', 'completed');
    });
  });

  it('shows permission warning when user lacks referral:read permission', () => {
    renderWithProviders([]);

    expect(screen.getByText('You do not have permission to view referrals.')).toBeInTheDocument();
  });
});
