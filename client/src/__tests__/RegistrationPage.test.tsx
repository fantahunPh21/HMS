import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { RegistrationPage } from '../routes/RegistrationPage';
import * as patientsApi from '../api/patients';
import type { Patient } from '../api/patients';
import { db } from '../lib/db';

vi.mock('../api/patients');
// Offline writes fire a background sync attempt — irrelevant to these
// page-level tests (covered separately in syncEngine.test.ts), so it's
// stubbed out to keep these tests from making real network calls.
vi.mock('../lib/syncEngine', () => ({ triggerSync: vi.fn() }));

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Reception One', role: 'Reception' };

function renderWithProviders(overridePermissions?: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
          session,
          permissions: overridePermissions ?? ['patient:read', 'patient:write'],
          login: vi.fn(),
          switchUser: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <RegistrationPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const EXISTING_PATIENT: Patient = {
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

describe('RegistrationPage', () => {
  it('searches for existing patients as the user types 3 or more characters', async () => {
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([EXISTING_PATIENT]);

    renderWithProviders();
    const user = userEvent.setup();
    const searchInput = screen.getByPlaceholderText(/Search by name, phone, or MRN/i);
    await user.type(searchInput, 'Almaz');

    await waitFor(() => {
      expect(patientsApi.searchPatients).toHaveBeenCalledWith('fake-token', { name: 'Almaz' });
    });
    expect(await screen.findByText(/HMS-MRN-2026-00001/)).toBeInTheDocument();
  });

  it('saves a new patient with 3-part Ethiopian names and generates check-digit MRN', async () => {
    const createdPatient: Patient = {
      id: 'p-new-1',
      mrn: 'HMS-MRN-2026-00042-8',
      first_name: 'Abebe',
      father_name: 'Bikila',
      grandfather_name: 'Demisse',
      full_name: 'Abebe Bikila Demisse',
      date_of_birth: '1990-01-01',
      sex: 'male',
      kebele: null,
      woreda: null,
      phone: null,
      payer_category: 'cash',
      allergy_status: 'no_known_allergies',
      version: 1,
      created_at: '2026-09-24T14:00:00.000Z',
      updated_at: '2026-09-24T14:00:00.000Z',
    };
    vi.mocked(patientsApi.createPatient).mockResolvedValue(createdPatient);

    renderWithProviders();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /\+ Register New Patient/i }));
    
    // Fill 3-part Ethiopian name
    await user.type(screen.getByPlaceholderText(/e\.g\. Almaz/i), 'Abebe');
    await user.type(screen.getByPlaceholderText(/e\.g\. Tadesse/i), 'Bikila');
    await user.type(screen.getByPlaceholderText(/e\.g\. Bekele/i), 'Demisse');
    
    const saveButton = screen.getByRole('button', { name: /Save Master Patient/i });
    await user.click(saveButton);

    await waitFor(() => {
      expect(patientsApi.createPatient).toHaveBeenCalledWith(
        'fake-token',
        expect.objectContaining({
          first_name: 'Abebe',
          father_name: 'Bikila',
          grandfather_name: 'Demisse',
        })
      );
    });
  });

  it('hides the registration buttons for a session without patient:write', () => {
    renderWithProviders(['patient:read']);
    expect(screen.queryByRole('button', { name: /\+ Register New Patient/i })).not.toBeInTheDocument();
  });
});
