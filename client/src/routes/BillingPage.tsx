import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaymentMethod } from '@hms/shared';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Typography,
  Row,
  Col,
  Modal,
  Space,
  Card,
  Tag,
  Tabs,
  Table,
  Select,
  Alert,
  Statistic,
  Descriptions,
  message,
  Divider,
} from 'antd';
import {
  SearchOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  DollarOutlined,
  StopOutlined,
  RollbackOutlined,
  FileProtectOutlined,
  AuditOutlined,
  PrinterOutlined,
  LockOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import { PAYER_CATEGORIES } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { Receipt, type ReceiptPaymentInfo } from '../components/Receipt';
import {
  getDraft,
  listInvoices,
  updateInvoiceAmount,
  voidInvoice,
  getCurrentShift,
  openShift,
  closeShift,
  recordPayment,
  getFinancialClearance,
  overrideFinancialClearance,
  type CreateInvoiceInput,
  type Invoice,
  type InvoiceLineItem,
} from '../api/invoices';
import { searchPatients, type Patient } from '../api/patients';
import { ApiError } from '../lib/api';
import { newId } from '../lib/offlineRegistration';
import { db, type LocalInvoice } from '../lib/db';
import { queueWrite } from '../lib/offlineWrite';

const { Text, Title, Paragraph } = Typography;

const PAY_ACTION_LABEL: Record<string, string> = {
  Cash: 'Collect payment',
  CBHI: 'Bill insurance',
  FeeWaiver: 'Waive charge',
};

function PatientSearchPanel({ onSelect }: { onSelect: (patient: Patient) => void }) {
  const { session } = useAuth();
  const [searchText, setSearchText] = useState('');

  const trimmed = searchText.trim();
  const searchQuery = useQuery({
    queryKey: ['patients', 'search', trimmed],
    queryFn: () => searchPatients(session!.token, { name: trimmed }),
    enabled: Boolean(session) && trimmed.length >= 2,
  });

  return (
    <section aria-label="Find patient to bill" className="card">
      <h2>Find patient</h2>
      <div style={{ maxWidth: 560 }}>
        <label
          htmlFor="billing-patient-search"
          style={{ display: 'block', marginBottom: 6, fontWeight: 600, fontSize: '0.85rem' }}
        >
          Search by name
        </label>
        <Input
          id="billing-patient-search"
          prefix={<SearchOutlined aria-hidden="true" style={{ color: '#94a3b8' }} />}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Type at least 2 characters…"
          size="large"
          allowClear
        />
      </div>

      <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(searchQuery.data ?? []).map((patient) => (
          <li
            key={patient.id}
            style={{
              padding: '10px 14px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>
              <strong>{patient.mrn}</strong> — {patient.full_name}
            </span>
            <Button type="primary" aria-label="Bill this patient" onClick={() => onSelect(patient)}>
              Bill this patient
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InvoiceDraftForm({
  patient,
  onCreated,
}: {
  patient: Patient;
  onCreated: (invoice: LocalInvoice) => void;
}) {
  const { session } = useAuth();
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  const [payerCategory, setPayerCategory] = useState<string>(patient.payer_category || 'Cash');
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  const draftQuery = useQuery({
    queryKey: ['invoices', 'draft', patient.id],
    queryFn: () => getDraft(session!.token, patient.id),
    enabled: Boolean(session),
  });

  useEffect(() => {
    if (draftQuery.data) {
      setLineItems(draftQuery.data.line_items);
      if (draftQuery.data.payer_category) {
        setPayerCategory(draftQuery.data.payer_category);
      }
    }
  }, [draftQuery.data]);

  const rawSubtotal = lineItems.reduce((acc, item) => acc + Number(item.qty) * Number(item.unit_price), 0);
  const totalAmount = Math.max(0, rawSubtotal - discountAmount);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const id = crypto.randomUUID();
    const payload: CreateInvoiceInput = {
      patient_id: patient.id,
      line_items: lineItems,
      payer_category: payerCategory,
    };

    const localInv: LocalInvoice = {
      id,
      invoice_id: null,
      patient_id: patient.id,
      mrn: patient.mrn,
      full_name: patient.full_name,
      line_items: lineItems,
      payer_category: payerCategory,
      amount: totalAmount,
      status: 'unpaid',
      sync_status: 'pending',
      version: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await queueWrite(
      'invoices',
      'create',
      id,
      payload,
      async () => {
        await db.invoices.put(localInv);
      },
      session!,
    );

    onCreated(localInv);
  };

  return (
    <form onSubmit={handleCreate} className="card" style={{ marginTop: '1rem' }}>
      <div className="page-header" style={{ margin: '0 0 1rem' }}>
        <div>
          <h3>Draft invoice for {patient.full_name}</h3>
          <p style={{ margin: 0, color: '#64748b' }}>MRN: {patient.mrn}</p>
        </div>
        <div>
          <label htmlFor="draft-payer-category" style={{ marginRight: 8, fontWeight: 600 }}>Payer:</label>
          <select
            id="draft-payer-category"
            value={payerCategory}
            onChange={(e) => setPayerCategory(e.target.value)}
            style={{ padding: '4px 8px', borderRadius: 4, border: '1px solid #cbd5e1' }}
          >
            {PAYER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: '1rem' }}>
        {lineItems.map((item, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
            }}
          >
            <span>
              <strong>{item.description}</strong> (Qty: {item.qty} × ETB {item.unit_price})
            </span>
            <span>ETB {(item.qty * item.unit_price).toFixed(2)}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Discount (ETB):</label>
          <Input
            type="number"
            min={0}
            value={discountAmount}
            onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
            style={{ width: 100 }}
          />
        </div>
        <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
          Total: ETB {totalAmount.toFixed(2)}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <Button type="primary" htmlType="submit">
          Create invoice
        </Button>
      </div>
    </form>
  );
}

export function BillingPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [activeTab, setActiveTab] = useState<'invoices' | 'paid' | 'shifts' | 'clearance'>('invoices');

  // Modals
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | LocalInvoice | null>(null);
  const [tenderMethod, setTenderMethod] = useState<PaymentMethod>('cash');
  const [tenderAmount, setTenderAmount] = useState<number>(0);
  const [tenderRef, setTenderRef] = useState<string>('');
  const [waiverReason, setWaiverReason] = useState('');
  const [supervisorStaffId, setSupervisorStaffId] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [paymentKey, setPaymentKey] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [receiptData, setReceiptData] = useState<LocalInvoice | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<ReceiptPaymentInfo | null>(null);

  // Shift modals
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [openingFloat, setOpeningFloat] = useState<number>(500);
  const [actualCashCounted, setActualCashCounted] = useState<number>(0);
  const [supervisorNotes, setSupervisorNotes] = useState<string>('');

  // Amount Adjust & Void Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [voidReason, setVoidReason] = useState<string>('');

  // Financial Clearance Modal
  const [clearanceMrnSearch, setClearanceMrnSearch] = useState('');
  const [clearanceOverrideReason, setClearanceOverrideReason] = useState('');

  const canCreateInvoice = permissions.includes('billing:invoice:create');
  const canReadInvoice = permissions.includes('billing:invoice:read');
  const canPayInvoice = permissions.includes('billing:invoice:pay');
  const canUpdateInvoice = permissions.includes('billing:invoice:update');
  const canManageShifts = permissions.includes('billing:shift:open');
  const canApproveWaiver = permissions.includes('billing:discount:approve');
  const canOverrideClearance = permissions.includes('billing:clearance:override');

  // Queries
  const currentShiftQuery = useQuery({
    queryKey: ['cashier', 'shift', 'current'],
    queryFn: () => getCurrentShift(session!.token),
    enabled: Boolean(session && canManageShifts),
  });

  const invoicesQuery = useQuery({
    queryKey: ['invoices'],
    queryFn: () => listInvoices(session!.token),
    enabled: Boolean(session && canReadInvoice),
  });

  // Local sync query
  const [localInvoices, setLocalInvoices] = useState<LocalInvoice[]>([]);
  useEffect(() => {
    db.invoices.toArray().then(setLocalInvoices);
  }, [invoicesQuery.data]);

  useEffect(() => {
    const onSyncComplete = () => {
      void db.invoices.toArray().then(setLocalInvoices);
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['cashier', 'shift'] });
    };
    window.addEventListener('hms:sync-complete', onSyncComplete);
    return () => window.removeEventListener('hms:sync-complete', onSyncComplete);
  }, [queryClient]);

  // Mutations
  const openShiftMutation = useMutation({
    mutationFn: () => openShift(session!.token, openingFloat),
    onSuccess: () => {
      message.success('Cashier shift opened successfully');
      setIsShiftModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['cashier', 'shift'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const closeShiftMutation = useMutation({
    mutationFn: () =>
      closeShift(session!.token, currentShiftQuery.data!.id, actualCashCounted, undefined, undefined, supervisorNotes),
    onSuccess: () => {
      message.success('Cashier shift closed and reconciled');
      setIsCloseShiftModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['cashier', 'shift'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const voidMutation = useMutation({
    mutationFn: () => voidInvoice(session!.token, selectedInvoice!.id, voidReason),
    onSuccess: () => {
      message.success('Invoice voided and charges released');
      setIsVoidModalOpen(false);
      setVoidReason('');
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const handlePay = async (invoice: Invoice | LocalInvoice) => {
    await queueWrite(
      'invoices',
      'pay',
      invoice.id,
      {},
      async () => {
        const existing = await db.invoices.get(invoice.id);
        if (existing) {
          await db.invoices.update(invoice.id, { status: 'paid' });
        } else {
          await db.invoices.put({
            id: invoice.id,
            invoice_id: invoice.invoice_id,
            patient_id: invoice.patient_id,
            mrn: invoice.mrn,
            full_name: invoice.full_name,
            line_items: invoice.line_items,
            payer_category: invoice.payer_category,
            amount: invoice.amount,
            status: 'paid',
            sync_status: 'pending',
            version: (invoice.version || 1) + 1,
            created_at: invoice.created_at || new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
        }
      },
      session!,
    );

    setLocalInvoices(await db.invoices.toArray());
    setReceiptData({
      id: invoice.id,
      invoice_id: invoice.invoice_id || 'PENDING-SYNC',
      patient_id: invoice.patient_id,
      mrn: invoice.mrn,
      full_name: invoice.full_name,
      amount: invoice.amount,
      payer_category: invoice.payer_category,
      line_items: invoice.line_items,
      status: 'paid',
      version: (invoice.version || 1) + 1,
      created_at: invoice.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    message.success('Payment recorded');
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['cashier', 'shift'] });
  };

  // Remembered on this device so the shift rule still works after an offline reload.
  const shiftKey = `hms.openShift.${session?.staffId}`;
  useEffect(() => {
    if (currentShiftQuery.data) localStorage.setItem(shiftKey, currentShiftQuery.data.id);
    else if (currentShiftQuery.data === null) localStorage.removeItem(shiftKey);
  }, [currentShiftQuery.data, shiftKey]);

  const takeCashOffline = async (invoice: Invoice | LocalInvoice) => {
    const hasShift =
      currentShiftQuery.data !== null &&
      Boolean(currentShiftQuery.data || localStorage.getItem(shiftKey));
    if (!hasShift) {
      message.error('Open a cashier shift before collecting cash.');
      return;
    }
    await handlePay(invoice);
  };

  const amountDue = (invoice: Invoice | LocalInvoice) =>
    Number(('balance_due' in invoice ? invoice.balance_due : undefined) ?? invoice.amount);

  // Online: the cashier chooses the tender. Offline: cash only, queued for sync.
  const startPayment = (invoice: Invoice | LocalInvoice) => {
    const category = invoice.payer_category?.toLowerCase();
    const method: PaymentMethod =
      category === 'cbhi' ? 'insurance_receivable' : category === 'feewaiver' ? 'waiver_grant' : 'cash';
    const notYetSynced = 'sync_status' in invoice && invoice.sync_status === 'pending';

    if (!navigator.onLine || notYetSynced) {
      if (method !== 'cash') {
        message.error('Insurance and waiver entries need a connection. Only cash can be taken offline.');
        return;
      }
      void takeCashOffline(invoice);
      return;
    }
    setSelectedInvoice(invoice);
    setTenderMethod(method);
    setTenderAmount(amountDue(invoice));
    setTenderRef('');
    setWaiverReason('');
    setSupervisorStaffId('');
    setSupervisorPin('');
    setPaymentKey(newId());
    setIsPayModalOpen(true);
  };

  const executePayment = async () => {
    if (!selectedInvoice || isPaying) return;
    setIsPaying(true);
    try {
      const payment = await recordPayment(session!.token, {
        patient_id: selectedInvoice.patient_id,
        shift_id: currentShiftQuery.data?.id,
        invoice_ids: [selectedInvoice.id],
        total_amount: amountDue(selectedInvoice),
        tendered_amount: tenderMethod === 'cash' ? tenderAmount : amountDue(selectedInvoice),
        method: tenderMethod,
        reference_number: tenderMethod === 'cash' || tenderMethod === 'waiver_grant' ? undefined : tenderRef.trim() || undefined,
        waiver_reason: tenderMethod === 'waiver_grant' ? waiverReason.trim() : undefined,
        supervisor_staff_id: tenderMethod === 'waiver_grant' && !canApproveWaiver ? supervisorStaffId.trim() : undefined,
        supervisor_pin: tenderMethod === 'waiver_grant' && !canApproveWaiver ? supervisorPin : undefined,
        // Reused if the cashier presses OK again, so one payment cannot be recorded twice.
        idempotency_key: paymentKey,
      });

      await db.invoices.update(selectedInvoice.id, { status: 'paid' });
      setLocalInvoices(await db.invoices.toArray());
      setReceiptPayment({
        receipt_number: payment.receipt_number,
        method: payment.method,
        reference_number: payment.reference_number,
      });
      setReceiptData({ ...selectedInvoice, status: 'paid', updated_at: payment.created_at });

      setIsPayModalOpen(false);
      message.success('Payment collected and receipt generated');
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['cashier', 'shift'] });
    } catch (err) {
      // fetch() throws TypeError when the server cannot be reached: cash is still queued.
      if (err instanceof TypeError && tenderMethod === 'cash') {
        setIsPayModalOpen(false);
        await takeCashOffline(selectedInvoice);
        return;
      }
      message.error((err as Error).message || 'Payment failed');
    } finally {
      setIsPaying(false);
    }
  };

  const handleAdjustAmount = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await updateInvoiceAmount(session!.token, selectedInvoice!.id, adjustAmount, adjustReason);
      message.success('Invoice amount updated');
      setIsAdjustModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    } catch (err) {
      message.error((err as Error).message || 'Failed to update amount');
    }
  };

  if (!canReadInvoice && !canCreateInvoice) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <Alert
          type="error"
          message="Access Restricted"
          description="You do not have permission to access the billing and cashier module."
          showIcon
        />
      </div>
    );
  }

  const mergedInvoicesMap = new Map<string, Invoice | LocalInvoice>();
  for (const inv of invoicesQuery.data || []) {
    mergedInvoicesMap.set(inv.id, inv);
  }
  for (const li of localInvoices) {
    if (li.sync_status === 'pending' || !mergedInvoicesMap.has(li.id)) {
      mergedInvoicesMap.set(li.id, li);
    }
  }
  const allInvoices = Array.from(mergedInvoicesMap.values());
  const unpaidInvoices = allInvoices.filter((inv) => inv.status === 'unpaid' || inv.status === 'issued');
  const paidInvoices = allInvoices.filter((inv) => inv.status === 'paid');

  const shift = currentShiftQuery.data;

  return (
    <div style={{ padding: '1.25rem', maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Cashier Shift Status Banner */}
      <Card size="small" style={{ borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <DollarOutlined style={{ fontSize: '1.5rem', color: '#059669' }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Title level={4} style={{ margin: 0 }}>Hospital Cashier & Revenue Billing</Title>
                {shift ? (
                  <Tag color="success" icon={<UnlockOutlined />}>Shift Open: {shift.shift_number}</Tag>
                ) : (
                  <Tag color="error" icon={<LockOutlined />}>No Active Shift</Tag>
                )}
              </div>
              <Text type="secondary" style={{ fontSize: '0.82rem' }}>
                Charges Ledger • Split Tender (Cash/Telebirr/CBE) • Fiscal Receipting • Financial Discharge Clearance
              </Text>
            </div>
          </div>

          <Space>
            {shift ? (
              <>
                <div style={{ textAlign: 'right', marginRight: 8 }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Expected Cash Drawer:</div>
                  <strong style={{ fontSize: '1rem', color: '#059669' }}>ETB {Number(shift.expected_cash_drawer).toFixed(2)}</strong>
                </div>
                <Button danger type="primary" onClick={() => setIsCloseShiftModalOpen(true)}>
                  Close Shift & Cash-up
                </Button>
              </>
            ) : (
              canManageShifts && (
                <Button type="primary" style={{ background: '#059669' }} onClick={() => setIsShiftModalOpen(true)}>
                  Open Cashier Shift
                </Button>
              )
            )}
          </Space>
        </div>
      </Card>

      {/* Main Billing Workflows */}
      <Row gutter={[16, 16]}>
        {/* Left Column: Patient Search & Draft */}
        {canCreateInvoice && (
          <Col xs={24} lg={10}>
            <PatientSearchPanel onSelect={(p) => setSelectedPatient(p)} />
            {selectedPatient && (
              <InvoiceDraftForm
                patient={selectedPatient}
                onCreated={async () => {
                  setSelectedPatient(null);
                  const stored = await db.invoices.toArray();
                  setLocalInvoices(stored);
                }}
              />
            )}
          </Col>
        )}

        {/* Right Column: Invoices & Cashier Workstation */}
        <Col xs={24} lg={canCreateInvoice ? 14 : 24}>
          <Card size="small" style={{ borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Tabs
              activeKey={activeTab}
              onChange={(k) => setActiveTab(k as typeof activeTab)}
              items={[
                {
                  key: 'invoices',
                  label: `Unpaid Invoices (${unpaidInvoices.length})`,
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {unpaidInvoices.length === 0 ? (
                        <p style={{ color: '#64748b', padding: '1rem', textAlign: 'center' }}>No unpaid invoices in queue.</p>
                      ) : (
                        unpaidInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            style={{
                              padding: '12px 14px',
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <strong style={{ fontSize: '0.95rem' }}>{inv.invoice_id || inv.id.slice(0, 8)}</strong>
                                <Tag color="blue">{inv.payer_category || 'Cash'}</Tag>
                                {'sync_status' in inv && inv.sync_status === 'pending' && <Tag color="gold">Pending sync</Tag>}
                              </div>
                              <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: 2 }}>
                                Patient: <strong>{inv.full_name}</strong> ({inv.mrn})
                              </div>
                              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                Total: <strong>ETB {Number(inv.amount).toFixed(2)}</strong>
                              </div>
                            </div>

                            <Space>
                              {canUpdateInvoice && (
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  aria-label="Adjust amount"
                                  onClick={() => {
                                    setSelectedInvoice(inv);
                                    setAdjustAmount(Number(inv.amount));
                                    setIsAdjustModalOpen(true);
                                  }}
                                >
                                  Adjust amount
                                </Button>
                              )}
                              <Button
                                size="small"
                                danger
                                icon={<StopOutlined />}
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setIsVoidModalOpen(true);
                                }}
                              >
                                Void
                              </Button>
                              {canPayInvoice && (
                                <Button
                                  type="primary"
                                  style={{ background: '#059669' }}
                                  icon={<CheckCircleOutlined />}
                                  aria-label={PAY_ACTION_LABEL[inv.payer_category || 'Cash'] || 'Collect payment'}
                                  onClick={() => startPayment(inv)}
                                >
                                  {PAY_ACTION_LABEL[inv.payer_category || 'Cash'] || 'Collect payment'}
                                </Button>
                              )}
                            </Space>
                          </div>
                        ))
                      )}
                    </div>
                  ),
                },
                {
                  key: 'paid',
                  label: `Paid Archive (${paidInvoices.length})`,
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {paidInvoices.slice(0, 20).map((inv) => (
                        <div
                          key={inv.id}
                          style={{
                            padding: '10px 14px',
                            background: '#f0fdf4',
                            border: '1px solid #bbf7d0',
                            borderRadius: 8,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 600 }}>{inv.invoice_id || inv.id}</span> — {inv.full_name} ({inv.mrn})
                            <div style={{ fontSize: '0.78rem', color: '#166534' }}>
                              Paid: ETB {Number(inv.amount).toFixed(2)} • {new Date(inv.updated_at).toLocaleString()}
                            </div>
                          </div>
                          <Space>
                            <Button
                              size="small"
                              icon={<PrinterOutlined />}
                              onClick={() => setReceiptData(inv)}
                            >
                              Receipt
                            </Button>
                            <Tag color="success">paid</Tag>
                          </Space>
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      {/* MODALS */}

      {/* 1. Open Shift Modal */}
      <Modal
        title="Open Cashier Shift"
        open={isShiftModalOpen}
        onCancel={() => setIsShiftModalOpen(false)}
        onOk={() => openShiftMutation.mutate()}
        confirmLoading={openShiftMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ fontWeight: 600 }}>Opening Cash Float (ETB):</label>
          <Input
            type="number"
            value={openingFloat}
            onChange={(e) => setOpeningFloat(Number(e.target.value))}
            placeholder="500"
          />
        </div>
      </Modal>

      {/* 2. Close Shift & Cash-Up Modal */}
      <Modal
        title="Close Shift & Cash-Up Reconciliation"
        open={isCloseShiftModalOpen}
        onCancel={() => setIsCloseShiftModalOpen(false)}
        onOk={() => closeShiftMutation.mutate()}
        confirmLoading={closeShiftMutation.isPending}
      >
        {shift && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label="Opening Float">ETB {Number(shift.opening_float).toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="Collected Cash">ETB {Number(shift.total_collected_cash).toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="Collected Digital (Telebirr/CBE)">ETB {Number(shift.total_collected_digital).toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="Expected Cash Drawer">ETB {Number(shift.expected_cash_drawer).toFixed(2)}</Descriptions.Item>
            </Descriptions>

            <div>
              <label style={{ fontWeight: 600 }}>Actual Counted Physical Cash in Drawer (ETB) *</label>
              <Input
                type="number"
                value={actualCashCounted}
                onChange={(e) => setActualCashCounted(Number(e.target.value))}
                placeholder="Counted cash amount"
              />
            </div>

            {actualCashCounted > 0 && (
              <div>
                <Text strong>Discrepancy (Over / Short): </Text>
                <Tag color={actualCashCounted === Number(shift.expected_cash_drawer) ? 'green' : 'red'}>
                  ETB {(actualCashCounted - Number(shift.expected_cash_drawer)).toFixed(2)}
                </Tag>
              </div>
            )}

            <div>
              <label style={{ fontWeight: 600 }}>Supervisor Handover Notes</label>
              <Input.TextArea
                rows={2}
                value={supervisorNotes}
                onChange={(e) => setSupervisorNotes(e.target.value)}
                placeholder="Bank deposit bag number, notes..."
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 3. Collect Payment POS Modal */}
      <Modal
        title="Collect Payment & Issue Receipt"
        open={isPayModalOpen}
        onCancel={() => setIsPayModalOpen(false)}
        onOk={executePayment}
        confirmLoading={isPaying}
        okButtonProps={{
          disabled:
            !currentShiftQuery.data ||
            (tenderMethod === 'waiver_grant' &&
              (!waiverReason.trim() ||
                (!canApproveWaiver && (!supervisorStaffId.trim() || !supervisorPin)))),
        }}
      >
        {selectedInvoice && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
              <div>Patient: <strong>{selectedInvoice.full_name}</strong> ({selectedInvoice.mrn})</div>
              <div>Invoice: <strong>{selectedInvoice.invoice_id}</strong></div>
              <div>Total Due: <strong style={{ color: '#059669', fontSize: '1.1rem' }}>ETB {amountDue(selectedInvoice).toFixed(2)}</strong></div>
            </div>

            {!currentShiftQuery.data && (
              <Alert
                type="error"
                showIcon
                message="No open cashier shift. Open a shift before collecting payments."
              />
            )}

            <div>
              <label style={{ fontWeight: 600 }}>Payment Tender Method:</label>
              <Select
                style={{ width: '100%' }}
                value={tenderMethod}
                onChange={(v) => setTenderMethod(v)}
                options={[
                  { label: 'Cash (Physical Birr)', value: 'cash' },
                  { label: 'Telebirr Mobile Payment', value: 'telebirr' },
                  { label: 'CBE Birr / Bank Transfer', value: 'cbe_birr' },
                  { label: 'Card POS Terminal', value: 'card_pos' },
                  { label: 'Insurance Claim Receivable', value: 'insurance_receivable' },
                  { label: 'Fee Waiver Grant', value: 'waiver_grant' },
                ]}
              />
            </div>

            {tenderMethod === 'cash' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontWeight: 600 }}>Tendered Cash (ETB):</label>
                  <Input
                    type="number"
                    value={tenderAmount}
                    onChange={(e) => setTenderAmount(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: 600 }}>Change Due:</label>
                  <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0284c7', paddingTop: 4 }}>
                    ETB {Math.max(0, tenderAmount - amountDue(selectedInvoice)).toFixed(2)}
                  </div>
                </div>
              </div>
            ) : tenderMethod === 'waiver_grant' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ fontWeight: 600 }}>Fee Waiver Reason (required):</label>
                  <Input.TextArea
                    rows={2}
                    value={waiverReason}
                    onChange={(e) => setWaiverReason(e.target.value)}
                    placeholder="Reason for granting fee waiver…"
                  />
                </div>
                {!canApproveWaiver && (
                  <>
                    <Alert
                      type="info"
                      showIcon
                      message="Supervisor approval is required to waive fees."
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ fontWeight: 600 }}>Supervisor Staff ID:</label>
                        <Input
                          value={supervisorStaffId}
                          onChange={(e) => setSupervisorStaffId(e.target.value)}
                          placeholder="e.g. ADMIN-01"
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 600 }}>Supervisor PIN:</label>
                        <Input.Password
                          value={supervisorPin}
                          onChange={(e) => setSupervisorPin(e.target.value)}
                          placeholder="Enter PIN"
                          inputMode="numeric"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div>
                <label style={{ fontWeight: 600 }}>Transaction Reference / Approval Code:</label>
                <Input
                  value={tenderRef}
                  onChange={(e) => setTenderRef(e.target.value)}
                  placeholder="e.g. Telebirr Txn ID: TB-987654"
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 4. Adjust Amount Modal */}
      <Modal
        title="Adjust Invoice Payment Amount"
        open={isAdjustModalOpen}
        onCancel={() => setIsAdjustModalOpen(false)}
        footer={null}
      >
        <form onSubmit={handleAdjustAmount}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label htmlFor="adjust-amount-input" style={{ fontWeight: 600 }}>Payment Amount (ETB)</label>
              <Input
                id="adjust-amount-input"
                type="number"
                min={0}
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(Number(e.target.value))}
              />
            </div>
            <div>
              <label style={{ fontWeight: 600 }}>Adjustment Justification Reason</label>
              <Input.TextArea
                rows={2}
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason for price alteration..."
              />
            </div>
            <Button type="primary" htmlType="submit" style={{ marginTop: 8 }}>
              Save amount
            </Button>
          </div>
        </form>
      </Modal>

      {/* 5. Void Modal */}
      <Modal
        title="Void Invoice & Release Charges"
        open={isVoidModalOpen}
        onCancel={() => setIsVoidModalOpen(false)}
        onOk={() => voidMutation.mutate()}
        confirmLoading={voidMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Alert
            type="warning"
            message="Voiding will cancel this invoice and release all attached clinical charges back to pending."
          />
          <label style={{ fontWeight: 600 }}>Void Reason *</label>
          <Input.TextArea
            rows={2}
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="Clinical order cancelled / Duplicate invoice created..."
          />
        </div>
      </Modal>

      {/* 6. Receipt Modal */}
      {receiptData && (
        <Modal
          title="Payment Receipt"
          open={Boolean(receiptData)}
          onCancel={() => setReceiptData(null)}
          footer={[
            <Button key="print" type="primary" icon={<PrinterOutlined />} onClick={() => window.print()}>
              Print Receipt
            </Button>,
            <Button key="close" onClick={() => setReceiptData(null)}>
              Close
            </Button>,
          ]}
        >
          <Receipt
            invoice={receiptData}
            paymentInfo={receiptPayment}
            onClose={() => {
              setReceiptData(null);
              setReceiptPayment(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
