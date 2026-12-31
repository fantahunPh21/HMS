import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';
import { App } from '../App';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import * as authApi from '../api/auth';

vi.mock('../api/auth');

function renderApp(session: AuthSession | null, overrides: Partial<Parameters<typeof AuthContext.Provider>[0]['value']> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthContext.Provider
          value={{
            session,
            permissions: [],
            login: vi.fn(),
            switchUser: vi.fn(),
            logout: vi.fn(),
            ...overrides,
          }}
        >
          <App />
        </AuthContext.Provider>
      </BrowserRouter>
    </QueryClientProvider>,
  );
}

const NURSE_SESSION: AuthSession = { token: 'first-token', staffId: 'STF-1', name: 'Test User', role: 'Reception' };

describe('App', () => {
  it('hides the nav menu and shows the login form when signed out', () => {
    renderApp(null);

    expect(screen.getByText('HMS')).toBeInTheDocument();
    expect(screen.getByText('Not signed in')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Registration' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Referrals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'EMR' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Billing' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'HMS Login' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows the nav menu once signed in', async () => {
    renderApp(NURSE_SESSION, { permissions: [...DEFAULT_ROLE_PERMISSIONS.Admin] });
    const user = userEvent.setup();

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registration' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Referrals' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'EMR' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Billing' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'User menu' }));
    expect(await screen.findByText('Sign out')).toBeInTheDocument();
    expect(screen.getByText('Edit profile')).toBeInTheDocument();
  });

  it('shows only Pharmacy and EMR nav links for a Pharmacist', () => {
    const pharmSession: AuthSession = {
      token: 'pharm-token',
      staffId: 'PHARM-01',
      name: 'Kaleb Yohannes (Pharmacist)',
      role: 'Pharmacist',
    };
    renderApp(pharmSession, { permissions: [...DEFAULT_ROLE_PERMISSIONS.Pharmacist] });

    expect(screen.getByRole('link', { name: 'Pharmacy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'EMR' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Registration' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'OPD' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'IPD' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Lab' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Referrals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Billing' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('switches the active user via the PIN quick-switch modal without a full re-login', async () => {
    const switchUser = vi.fn();
    const newSession: AuthSession = { token: 'second-token', staffId: 'STF-2', name: 'Other Nurse', role: 'Nurse' };
    vi.mocked(authApi.login).mockResolvedValue(newSession);

    renderApp(NURSE_SESSION, { switchUser });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'User menu' }));
    await user.click(await screen.findByText('Switch user'));
    expect(screen.getByRole('dialog', { name: 'Switch user' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Staff ID'), 'STF-2');
    await user.type(screen.getByLabelText('PIN'), '4321');
    await user.click(screen.getByRole('button', { name: 'Switch' }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith('STF-2', '4321');
      expect(switchUser).toHaveBeenCalledWith(newSession);
    });
    expect(screen.queryByRole('dialog', { name: 'Switch user' })).not.toBeInTheDocument();
  });

  it('closes the PIN quick-switch modal on Cancel without switching', async () => {
    renderApp(NURSE_SESSION);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'User menu' }));
    await user.click(await screen.findByText('Switch user'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog', { name: 'Switch user' })).not.toBeInTheDocument();
  });
});
