import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../auth/LoginPage';
import { AuthProvider } from '../auth/AuthContext';
import * as authApi from '../api/auth';

vi.mock('../api/auth');

describe('LoginPage', () => {
  it('logs in on submit and shows the signed-in state', async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      token: 'fake-token',
      staffId: 'STF-1',
      name: 'Test Nurse',
      role: 'Nurse',
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Staff ID'), 'STF-1');
    await user.type(screen.getByLabelText('PIN'), '1234');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith('STF-1', '1234');
    });
    expect(await screen.findByText(/Signed in as Test Nurse/)).toBeInTheDocument();
  });

  it('shows an error message when login fails', async () => {
    const { ApiError } = await import('../lib/api');
    vi.mocked(authApi.login).mockRejectedValue(new ApiError(401, 'Invalid staff_id or PIN'));

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Staff ID'), 'STF-1');
    await user.type(screen.getByLabelText('PIN'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid staff_id or PIN');
  });
});
