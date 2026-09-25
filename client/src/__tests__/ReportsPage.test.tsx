import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { ReportsPage } from '../routes/ReportsPage';
import * as hmisApi from '../api/hmisExports';
import type { HmisExportRecord, HmisSummaryData } from '../api/hmisExports';

vi.mock('../api/hmisExports');

const session: AuthSession = {
  token: 'fake-token',
  staffId: 'HMIS-1',
  name: 'HMIS Officer Selam',
  role: 'HMISFocalPerson',
};

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <ReportsPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const SAMPLE_SUMMARY: HmisSummaryData = {
  period: '2026-01',
  ethiopian_period: '2018-Tir',
  generated_at: '2026-02-01T00:00:00.000Z',
  opd: {
    total_visits: 142,
    male_visits: 68,
    female_visits: 74,
    unknown_sex_visits: 0,
    under_5: 25,
    age_5_and_above: 117,
    unknown_age_visits: 0,
    top_diagnoses: [
      { code: 'B50.9', name: 'Plasmodium falciparum malaria, unspecified', count: 45, under_5_count: 10, age_5_plus_count: 35 },
      { code: 'J06.9', name: 'Acute upper respiratory infection, unspecified', count: 32, under_5_count: 15, age_5_plus_count: 17 },
    ],
  },
  ipd: {
    total_admissions: 18,
    total_discharges: 14,
    currently_admitted: 4,
    recovered_count: 12,
    died_count: 1,
    referred_count: 1,
    against_medical_advice_count: 0,
    absconded_count: 0,
    inpatient_mortality_rate: 7.14,
    avg_length_of_stay_days: 3.5,
    midnight_bed_census: 4,
  },
  lab: {
    total_orders: 86,
    total_resulted: 82,
    total_flagged: 12,
    avg_turnaround_minutes: 45,
    tests_by_type: [
      { test_type: 'RDT_MALARIA', count: 50 },
      { test_type: 'CBC', count: 36 },
    ],
  },
  pharmacy: {
    total_prescriptions: 95,
    total_items_dispensed: 90,
    total_dosage_units_dispensed: 90,
    stockout_items_count: 0,
  },
  referrals: {
    outbound_count: 5,
    inbound_count: 8,
    feedback_received_count: 4,
  },
  billing: {
    total_billed: 15400,
    net_cash_collected: 8200,
    cbhi_claims_billed: 6000,
    fee_waiver_subsidy: 1200,
    refunds_deducted: 0,
  },
  data_quality: {
    completeness_score: 98,
    is_valid: true,
    unmapped_diagnoses_count: 0,
    unresulted_orders_count: 4,
    validation_warnings: [],
  },
};

const SAMPLE_EXPORT_RECORD: HmisExportRecord = {
  id: 'exp-1',
  export_id: 'HMS-EXP-2026-00001',
  period: '2026-01',
  ethiopian_period: '2018-Tir',
  indicator_set: 'full_hmis_indicators',
  status: 'approved',
  version: 1,
  checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  file_path: 'dhis2_export_2026-01.json',
  submitted_by: 'HMIS-1',
  submitter_name: 'HMIS Officer Selam',
  submitted_at: '2026-02-01T10:00:00.000Z',
  approver_id: null,
  approver_name: null,
  approved_at: null,
  completeness_score: 98,
  is_closed: false,
  created_at: '2026-02-01T10:00:00.000Z',
  updated_at: '2026-02-01T10:00:00.000Z',
};

describe('ReportsPage', () => {
  it('renders aggregated indicators on the summary cards', async () => {
    vi.mocked(hmisApi.getHmisPreview).mockResolvedValue(SAMPLE_SUMMARY);
    vi.mocked(hmisApi.listHmisExports).mockResolvedValue([SAMPLE_EXPORT_RECORD]);

    renderWithProviders(['hmis:export:read', 'hmis:export:create']);

    expect(await screen.findByText('142')).toBeInTheDocument(); // OPD total
    expect(screen.getByText('Data Quality Score')).toBeInTheDocument();
    expect(screen.getByText('EC: 2018-Tir')).toBeInTheDocument();
  });

  it('generates a DHIS2 export and triggers download', async () => {
    vi.mocked(hmisApi.getHmisPreview).mockResolvedValue(SAMPLE_SUMMARY);
    vi.mocked(hmisApi.listHmisExports).mockResolvedValue([]);
    vi.mocked(hmisApi.createHmisExport).mockResolvedValue({
      export: SAMPLE_EXPORT_RECORD,
      payload: '{"dataSet":"ETH_HMIS_MONTHLY_FACILITY_DATASET_V2"}',
      contentType: 'application/json',
      filename: 'dhis2_export_2026-01.json',
      checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    });

    // Mock createObjectURL & revokeObjectURL
    const createObjectUrl = vi.fn().mockReturnValue('blob:mock-url');
    const revokeObjectUrl = vi.fn();
    window.URL.createObjectURL = createObjectUrl;
    window.URL.revokeObjectURL = revokeObjectUrl;

    renderWithProviders(['hmis:export:read', 'hmis:export:create']);
    const user = userEvent.setup();

    await screen.findByText('142');

    const generateBtn = screen.getByRole('button', { name: 'Generate & Export' });
    await user.click(generateBtn);

    await waitFor(() => {
      expect(hmisApi.createHmisExport).toHaveBeenCalledWith(
        'fake-token',
        expect.objectContaining({
          format: 'json',
          indicator_set: 'full_hmis_indicators',
        }),
      );
    });

    expect(createObjectUrl).toHaveBeenCalled();
  });

  it('shows permission warning when user lacks hmis:export:read', () => {
    renderWithProviders([]);

    expect(
      screen.getByText('You do not have permission to view or export HMIS and facility reports.'),
    ).toBeInTheDocument();
  });
});
