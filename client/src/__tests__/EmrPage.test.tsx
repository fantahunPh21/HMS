import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { EmrPage } from '../routes/EmrPage';
import * as emrApi from '../api/emr';
import * as patientsApi from '../api/patients';
import type { PatientEmrRecord } from '../api/emr';
import type { Patient } from '../api/patients';

vi.mock('../api/emr');
vi.mock('../api/patients');

const session: AuthSession = {
  token: 'fake-token',
  staffId: 'DOC-1',
  name: 'Dr. Aster',
  role: 'Doctor',
};

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <EmrPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const SAMPLE_PATIENT: Patient = {
  id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Dawit Bekele',
  date_of_birth: '1985-05-12',
  sex: 'Male',
  kebele: '04',
  woreda: 'Bole',
  phone: '0912345678',
  payer_category: 'CBHI',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_EMR: PatientEmrRecord = {
  patient: SAMPLE_PATIENT,
  problem_list: [
    {
      diagnosis_code: 'I10',
      description: 'Essential (primary) hypertension',
      first_recorded: '2026-01-10T00:00:00.000Z',
      last_recorded: '2026-02-15T00:00:00.000Z',
      occurrence_count: 3,
    },
  ],
  curated_problems: [
    {
      id: 'cp-1',
      patient_id: 'p1',
      diagnosis_code: 'I10',
      diagnosis_title: 'Essential (primary) hypertension',
      status: 'active',
      verification_status: 'confirmed',
      onset_date: '2026-01-10',
      resolved_date: null,
      recorded_by: 'DOC-1',
      author_name: 'Dr. Aster',
      notes: 'Stage 2 HTN',
      created_at: '2026-01-10T00:00:00.000Z',
      updated_at: '2026-01-10T00:00:00.000Z',
    },
  ],
  medications: [
    {
      id: 'rx-1',
      rx_id: 'HMS-RX-2026-00001',
      source: 'opd',
      source_id: 'v1',
      items: [{ drug: 'Amlodipine 5mg', qty: 30, dose: '1 daily' }],
      status: 'dispensed',
      created_at: '2026-01-10T00:00:00.000Z',
    },
  ],
  medication_profile: [
    {
      id: 'mp-1',
      patient_id: 'p1',
      source: 'opd_rx',
      source_id: 'HMS-RX-2026-00001',
      drug_name: 'Amlodipine 5mg',
      dosage: '5mg',
      route: 'Oral',
      frequency: 'Once Daily',
      duration: '30 days',
      status: 'dispensed',
      prescribed_at: '2026-01-10T00:00:00.000Z',
      created_at: '2026-01-10T00:00:00.000Z',
    },
  ],
  lab_history: [
    {
      id: 'lab-1',
      order_id: 'HMS-LAB-2026-00001',
      source: 'opd',
      test_type: 'RBS',
      status: 'resulted',
      result: '185 mg/dL (High)',
      flagged: true,
      created_at: '2026-01-10T00:00:00.000Z',
    },
  ],
  lab_diagnostics: [
    {
      id: 'lab-1',
      order_id: 'HMS-LAB-2026-00001',
      source: 'opd',
      test_type: 'RBS',
      status: 'resulted',
      released: true,
      result: '185',
      unit: 'mg/dL',
      reference_range: '70-140 mg/dL',
      flagged: true,
      critical: false,
      instrument_name: 'Roche Cobas c311',
      created_at: '2026-01-10T00:00:00.000Z',
    },
  ],
  timeline: [
    {
      id: 'v1',
      encounter_type: 'opd_visit',
      document_id: 'HMS-OPD-2026-00001',
      date: '2026-01-10T00:00:00.000Z',
      summary: 'OPD Visit — Essential (primary) hypertension',
      details: {
        status: 'completed',
        vitals: { bloodPressureSystolic: 150, bloodPressureDiastolic: 95 },
        notes: 'Follow-up for elevated BP',
      },
    },
  ],
  clinical_notes: [],
  vitals_trends: [],
  immunizations: [],
  past_history: [],
  care_alerts: [],
  identifiers: [
    {
      id: 'id-1',
      patient_id: 'p1',
      identifier_type: 'mrn',
      identifier_value: 'HMS-MRN-2026-00001',
      is_primary: true,
      status: 'active',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ],
};

describe('EmrPage', () => {
  it('searches for patient and loads longitudinal EMR profile', async () => {
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([SAMPLE_PATIENT]);
    vi.mocked(emrApi.getPatientEmr).mockResolvedValue(SAMPLE_EMR);

    renderWithProviders(['patient:read', 'emr:read']);
    const user = userEvent.setup();

    const searchInput = screen.getByPlaceholderText(/Search by Name, MRN/i);
    await user.type(searchInput, 'Dawit');

    const patientRow = await screen.findByText('Dawit Bekele');
    await user.click(patientRow);

    expect(await screen.findByRole('heading', { name: 'Dawit Bekele' })).toBeInTheDocument();
    expect(screen.getByText(/CBHI/)).toBeInTheDocument();
    expect(screen.getByText(/HMS-OPD-2026-00001/)).toBeInTheDocument();
  }, 15000);

  it('switches tabs to view Problem List, Medications, and Lab Diagnostics', async () => {
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([SAMPLE_PATIENT]);
    vi.mocked(emrApi.getPatientEmr).mockResolvedValue(SAMPLE_EMR);

    renderWithProviders(['patient:read', 'emr:read']);
    const user = userEvent.setup();

    const searchInput = screen.getByPlaceholderText(/Search by Name, MRN/i);
    await user.type(searchInput, 'Dawit');

    const patientRow = await screen.findByText('Dawit Bekele');
    await user.click(patientRow);

    expect(await screen.findByRole('heading', { name: 'Dawit Bekele' })).toBeInTheDocument();

    // Switch to Problem List
    const problemTab = await screen.findByRole('tab', { name: /Curated Problem List/i });
    fireEvent.click(problemTab);
    expect(await screen.findByText('Essential (primary) hypertension')).toBeInTheDocument();
    expect(screen.getByText('I10')).toBeInTheDocument();

    // Switch to Medications
    const medsTab = await screen.findByRole('tab', { name: /Medication Profile/i });
    fireEvent.click(medsTab);
    expect(await screen.findByText('Amlodipine 5mg')).toBeInTheDocument();

    // Switch to Lab Diagnostics
    const labsTab = await screen.findByRole('tab', { name: /Released Diagnostics/i });
    fireEvent.click(labsTab);
    expect(await screen.findByText('HMS-LAB-2026-00001')).toBeInTheDocument();
    expect(screen.getByText('ABNORMAL')).toBeInTheDocument();
    expect(screen.getByText('185')).toBeInTheDocument();
  }, 25000);

  it('shows permission message when user lacks patient:read and emr:read', () => {
    renderWithProviders([]);

    expect(screen.getByText('You do not have permission to view patient medical records.')).toBeInTheDocument();
  });
});
