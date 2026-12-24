import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { HospitalSettings, Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { SettingsPage } from '../routes/SettingsPage';
import * as settingsApi from '../api/settings';

vi.mock('../api/settings');

const session: AuthSession = {
  token: 'fake-admin-token',
  staffId: 'STF-ADMIN',
  name: 'System Admin',
  role: 'SystemAdministrator',
};

const MOCK_SETTINGS: HospitalSettings = {
  id: '1',
  hospital_name: 'St. Paul Millennium Hospital',
  hospital_subtitle: 'Medical Center & Teaching Hospital',
  facility_code: 'SPHMMC-001',
  logo_url: 'https://example.com/logo.png',
  phone: '+251-112-750125',
  email: 'info@sphmmc.edu.et',
  address: 'Gulele Sub-City, Swaziland St.',
  region: 'Addis Ababa',
  woreda: 'Woreda 08',
  currency_code: 'ETB',
  registration_fee: 50,
  opd_consultation_fee: 150,
  default_lab_fee: 100,
  receipt_header_text: 'Thank you for choosing our hospital.',
  receipt_footer_text: 'Official Government Hospital Receipt',
  offline_sync_interval_seconds: 30,
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <SettingsPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('SettingsPage', () => {
  it('displays access restriction alert when user lacks settings:write permission', () => {
    renderWithProviders(['settings:read']);

    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
    expect(
      screen.getByText(/You do not have permission to modify hospital settings/),
    ).toBeInTheDocument();
  });

  it('loads and displays existing hospital settings in the form', async () => {
    vi.mocked(settingsApi.getSettings).mockResolvedValue(MOCK_SETTINGS);

    renderWithProviders(['settings:read', 'settings:write']);

    expect(await screen.findByDisplayValue('St. Paul Millennium Hospital')).toBeInTheDocument();
    expect(screen.getByDisplayValue('SPHMMC-001')).toBeInTheDocument();
  });

  it('updates hospital settings upon form submission', async () => {
    vi.mocked(settingsApi.getSettings).mockResolvedValue(MOCK_SETTINGS);
    vi.mocked(settingsApi.updateSettings).mockResolvedValue({
      ...MOCK_SETTINGS,
      hospital_name: 'Tikur Anbessa Specialized Hospital',
    });

    renderWithProviders(['settings:read', 'settings:write']);
    const user = userEvent.setup();

    const nameInput = await screen.findByDisplayValue('St. Paul Millennium Hospital');
    await user.clear(nameInput);
    await user.type(nameInput, 'Tikur Anbessa Specialized Hospital');

    const saveButton = screen.getByRole('button', { name: /Save settings/i });
    await user.click(saveButton);

    expect(settingsApi.updateSettings).toHaveBeenCalledWith(
      'fake-admin-token',
      expect.objectContaining({
        hospital_name: 'Tikur Anbessa Specialized Hospital',
      }),
    );
  });
});
