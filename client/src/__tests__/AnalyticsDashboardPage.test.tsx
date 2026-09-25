import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { AnalyticsDashboardPage } from '../routes/AnalyticsDashboardPage';
import * as analyticsApi from '../api/analytics';
import type { HospitalAnalyticsDashboard } from '../api/analytics';

vi.mock('../api/analytics');

const session: AuthSession = {
  token: 'fake-token',
  staffId: 'ADMIN-1',
  name: 'Hospital Director',
  role: 'SystemAdministrator',
};

function renderDashboard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions: [], login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <AnalyticsDashboardPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const SAMPLE_DASHBOARD: HospitalAnalyticsDashboard = {
  generated_at: '2026-03-01T12:00:00.000Z',
  bed_occupancy: {
    total_beds: 50,
    total_occupied: 35,
    total_available: 15,
    overall_occupancy_rate: 70,
    wards: [
      {
        ward_id: 'w1',
        ward_name: 'Medical Ward',
        total_beds: 30,
        occupied_beds: 24,
        available_beds: 6,
        occupancy_rate: 80,
      },
    ],
  },
  inventory_alerts: {
    out_of_stock_count: 2,
    low_stock_count: 5,
    expired_count: 1,
    near_expiry_count: 3,
    alerts: [
      {
        id: 'item-1',
        item_code: 'DRUG-001',
        name: 'Amoxicillin 500mg',
        unit: 'capsules',
        stock_qty: 0,
        reorder_level: 200,
        expiry_date: '2026-12-31',
        alert_type: 'out_of_stock',
      },
    ],
  },
  revenue: {
    total_billed: 120000,
    cash_revenue: 65000,
    cbhi_revenue: 45000,
    fee_waiver_amount: 10000,
    unpaid_invoices_count: 12,
    unpaid_amount: 15000,
    paid_invoices_count: 150,
  },
  activity: {
    today: {
      opd_visits: 42,
      admissions: 6,
      discharges: 4,
      lab_orders: 28,
      prescriptions_dispensed: 35,
      referrals_out: 2,
      referrals_in: 3,
    },
    this_month: {
      opd_visits: 850,
      admissions: 120,
      discharges: 110,
      lab_orders: 540,
      prescriptions_dispensed: 780,
      referrals_out: 25,
      referrals_in: 40,
    },
  },
};

describe('AnalyticsDashboardPage', () => {
  it('renders bed occupancy, stockout alerts, revenue breakdown, and clinical activity', async () => {
    vi.mocked(analyticsApi.getHospitalAnalytics).mockResolvedValue(SAMPLE_DASHBOARD);

    renderDashboard();

    // Bed occupancy
    expect(await screen.findByText('70%')).toBeInTheDocument();
    expect(screen.getByText('Medical Ward')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();

    // Stockouts
    expect(screen.getByText('Amoxicillin 500mg')).toBeInTheDocument();
    expect(screen.getByText('OUT OF STOCK')).toBeInTheDocument();

    // Revenue
    expect(screen.getByText('ETB 120,000')).toBeInTheDocument();
    expect(screen.getByText('ETB 65,000')).toBeInTheDocument();
    expect(screen.getByText('ETB 45,000')).toBeInTheDocument();

    // Activity
    expect(screen.getByText('OPD Consultations')).toBeInTheDocument();
    expect(screen.getByText('850')).toBeInTheDocument();
  });
});
