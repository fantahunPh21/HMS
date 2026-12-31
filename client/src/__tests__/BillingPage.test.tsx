import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Permission } from '@hms/shared';
import { AuthContext, type AuthSession } from '../auth/AuthContext';
import { BillingPage } from '../routes/BillingPage';
import * as invoicesApi from '../api/invoices';
import * as patientsApi from '../api/patients';
import type { Invoice, InvoiceDraft } from '../api/invoices';
import type { Patient } from '../api/patients';
import { db } from '../lib/db';

vi.mock('../api/invoices');
vi.mock('../api/patients');
vi.mock('../lib/syncEngine', () => ({ triggerSync: vi.fn() }));

const session: AuthSession = { token: 'fake-token', staffId: 'STF-1', name: 'Cashier One', role: 'Cashier' };

function renderWithProviders(permissions: Permission[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ session, permissions, login: vi.fn(), switchUser: vi.fn(), logout: vi.fn() }}
      >
        <BillingPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const PATIENT: Patient = {
  id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  date_of_birth: null,
  sex: null,
  kebele: null,
  woreda: null,
  phone: null,
  payer_category: 'Cash',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const DRAFT: InvoiceDraft = {
  patient_id: 'p1',
  payer_category: 'Cash',
  line_items: [{ description: 'OPD consultation', qty: 1, unit_price: 100 }],
};

const CREATED_INVOICE: Invoice = {
  id: 'inv1',
  invoice_id: 'HMS-INV-2026-00001',
  patient_id: 'p1',
  mrn: 'HMS-MRN-2026-00001',
  full_name: 'Almaz Getachew',
  line_items: DRAFT.line_items,
  payer_category: 'Cash',
  amount: 100,
  status: 'unpaid',
  version: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('BillingPage', () => {
  beforeEach(async () => {
    await db.invoices.clear();
    await db.syncQueue.clear();
    vi.mocked(invoicesApi.getCurrentShift).mockResolvedValue(null);
  });

  it('finds a patient, shows auto-calculated charges, and saves the invoice locally pending sync', async () => {
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([PATIENT]);
    vi.mocked(invoicesApi.getDraft).mockResolvedValue(DRAFT);
    vi.mocked(invoicesApi.listInvoices).mockResolvedValue([]);

    renderWithProviders(['billing:invoice:create', 'billing:invoice:read', 'billing:invoice:pay']);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Search by name'), 'Almaz');
    await user.click(await screen.findByRole('button', { name: 'Bill this patient' }));

    expect(await screen.findByText(/OPD consultation/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create invoice' }));

    expect(invoicesApi.createInvoice).not.toHaveBeenCalled();

    expect(await screen.findByText('Pending sync')).toBeInTheDocument();

    const [localInvoice] = await db.invoices.toArray();
    expect(localInvoice).toMatchObject({
      patient_id: 'p1',
      invoice_id: null,
      amount: 100,
      status: 'unpaid',
    });

    const [queued] = await db.syncQueue.toArray();
    expect(queued).toMatchObject({
      table: 'invoices',
      action: 'create',
      status: 'pending',
      payload: { patient_id: 'p1', line_items: DRAFT.line_items, payer_category: 'Cash' },
    });
  });

  it('pays an unpaid invoice locally, queues it for sync, and shows the receipt', async () => {
    vi.mocked(invoicesApi.getCurrentShift).mockResolvedValue({ id: 'shift-1' } as never);
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([]);
    vi.mocked(invoicesApi.listInvoices).mockResolvedValue([CREATED_INVOICE]);

    renderWithProviders(['billing:invoice:create', 'billing:invoice:read', 'billing:invoice:pay']);
    const user = userEvent.setup();

    const collect = await screen.findByRole('button', { name: 'Collect payment' }, { timeout: 5000 });
    // Without a connection, cash is taken in one click and queued, inside an open shift.
    localStorage.setItem('hms.openShift.STF-1', 'shift-1');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(collect);

    expect(invoicesApi.payInvoice).not.toHaveBeenCalled();

    expect(await screen.findByText('paid')).toBeInTheDocument();

    const [queued] = await db.syncQueue.toArray();
    expect(queued).toMatchObject({ table: 'invoices', action: 'pay', recordId: 'inv1', status: 'pending' });

    const [localInvoice] = await db.invoices.toArray();
    expect(localInvoice).toMatchObject({ id: 'inv1', status: 'paid' });
  });

  it('allows an administrator to adjust the payment amount on an unpaid invoice', async () => {
    vi.mocked(patientsApi.searchPatients).mockResolvedValue([]);
    vi.mocked(invoicesApi.listInvoices).mockResolvedValue([CREATED_INVOICE]);
    vi.mocked(invoicesApi.updateInvoiceAmount).mockResolvedValue({
      ...CREATED_INVOICE,
      amount: 60,
    });

    renderWithProviders(['billing:invoice:read', 'billing:invoice:update']);
    const user = userEvent.setup();

    const adjustBtn = await screen.findByRole('button', { name: 'Adjust amount' }, { timeout: 5000 });
    expect(adjustBtn).toBeInTheDocument();
    await user.click(adjustBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const amountInput = screen.getByLabelText('Payment Amount (ETB)');
    await user.clear(amountInput);
    await user.type(amountInput, '60');

    await user.click(screen.getByRole('button', { name: 'Save amount' }));

    expect(invoicesApi.updateInvoiceAmount).toHaveBeenCalledWith(
      'fake-token',
      'inv1',
      60,
      '',
    );
  });

  it('hides create/pay sections without the matching permissions', () => {
    renderWithProviders([]);

    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(screen.queryByText('Unpaid invoices')).not.toBeInTheDocument();
  });
});
