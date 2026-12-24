import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, Input, Typography, Row, Col, Tag, Tabs, Card, Table, Statistic, Alert, Modal, Space, Badge } from 'antd';
import {
  SearchOutlined,
  PlusOutlined,
  ShopOutlined,
  SendOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  MedicineBoxOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { adjustStock, listAlerts, listInventory, type InventoryItem } from '../api/inventoryItems';
import {
  listPrescriptions,
  type Prescription,
  type PrescriptionItem,
  type Shortage,
} from '../api/prescriptions';
import { getQueue } from '../api/opdVisits';
import {
  getPharmacyStores,
  getBatches,
  getExpiryDashboard,
  getIndents,
  createIndent,
  getSivs,
  createSiv,
  receiveSiv,
  type ItemBatch,
} from '../api/pharmacy';
import { ApiError } from '../lib/api';
import { db, type LocalPrescription } from '../lib/db';
import { queueWrite } from '../lib/offlineWrite';

const { Title, Text } = Typography;

function AlertsBanner() {
  const { session } = useAuth();
  const alertsQuery = useQuery({
    queryKey: ['inventory', 'alerts'],
    queryFn: () => listAlerts(session!.token),
    enabled: Boolean(session),
  });

  const alerts = alertsQuery.data ?? [];
  if (alerts.length === 0) return null;

  return (
    <section aria-label="Stock alerts" role="alert" className="alert-warning card" style={{ marginBottom: 16 }}>
      <h2>Alerts</h2>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {alerts.map((item) => (
          <li
            key={item.id}
            style={{
              padding: '8px 12px',
              background: '#fff',
              border: '1px solid #fde68a',
              borderRadius: 6,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>
              {item.item_code} — {item.name}: {item.stock_qty} in stock (reorder at{' '}
              {item.reorder_level})
              {item.expiry_date ? `, expires ${item.expiry_date}` : ''}
            </span>
            <Tag color="error">LOW STOCK</Tag>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DispensingTab() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [dispenseError, setDispenseError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<Shortage[]>([]);

  const prescriptionsQuery = useQuery({
    queryKey: ['prescriptions', 'list'],
    queryFn: () => listPrescriptions(session!.token),
    enabled: Boolean(session),
  });

  const queueQuery = useQuery({
    queryKey: ['opd-visits', 'queue'],
    queryFn: () => getQueue(session!.token),
    enabled: Boolean(session),
  });

  const itemsQuery = useQuery({
    queryKey: ['inventory', 'list'],
    queryFn: () => listInventory(session!.token),
    enabled: Boolean(session),
  });

  const dispenseMutation = useMutation({
    mutationFn: async (rx: Prescription) => {
      await queueWrite(
        'prescriptions',
        'dispense',
        rx.id,
        {},
        async () => {
          await db.prescriptions.put({
            ...rx,
            status: 'dispensed',
            version: rx.version + 1,
            updated_at: new Date().toISOString(),
          });
        },
        session!,
      );
    },
    onSuccess: () => {
      setDispenseError(null);
      setShortages([]);
      void queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.body as { error?: string; shortages?: Shortage[] };
        setDispenseError(body.error ?? 'Insufficient stock to dispense this prescription');
        setShortages(body.shortages ?? []);
      } else {
        setDispenseError(err instanceof Error ? err.message : 'Failed to dispense');
      }
    },
  });

  const prescriptions = prescriptionsQuery.data ?? [];
  const pendingRx = prescriptions.filter((r) => r.status === 'pending');

  return (
    <Row gutter={[20, 20]}>
      {/* Prescriptions Queue / Dispensing */}
      {permissions.includes('pharmacy:prescription:dispense') && (
        <Col xs={24} lg={12}>
          <section aria-label="Prescriptions queue" className="card" style={{ padding: '1.25rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: '1.1rem', margin: 0, color: 'var(--color-primary-dark)' }}>
                Pending prescriptions
              </h2>
              <Tag color="blue">{pendingRx.length} pending</Tag>
            </div>

            {dispenseError && (
              <Alert
                type="error"
                message={dispenseError}
                description={
                  shortages.length > 0 ? (
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {shortages.map((s, idx) => (
                        <li key={idx}>
                          {s.item_code}: requested {s.requested}, available {s.available}
                        </li>
                      ))}
                    </ul>
                  ) : undefined
                }
                showIcon
                role="alert"
                style={{ marginBottom: 12 }}
              />
            )}

            {prescriptionsQuery.isLoading && <Text type="secondary">Loading prescriptions…</Text>}

            {!prescriptionsQuery.isLoading && prescriptions.length === 0 && (
              <Text type="secondary">No prescriptions waiting.</Text>
            )}

            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {prescriptions.map((rx) => (
                <li
                  key={rx.id}
                  style={{
                    padding: '12px 14px',
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: '#1e293b' }}>
                      {rx.rx_id}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
                      {rx.items.map((i) => `${i.item_code} (qty: ${i.qty}) — ${i.dose}`).join(', ')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StatusBadge status={rx.status} />
                    {rx.status === 'pending' && (
                      <Button
                        type="primary"
                        size="small"
                        onClick={() => dispenseMutation.mutate(rx)}
                        loading={dispenseMutation.isPending}
                      >
                        Dispense
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </Col>
      )}

      {/* Prescription Intake Form (for doctors/prescribers) */}
      {permissions.includes('prescription:create') && (
        <Col xs={24} lg={12}>
          <PrescriptionIntakeForm
            visits={queueQuery.data ?? []}
            inventoryItems={itemsQuery.data ?? []}
            onCreated={() => void queryClient.invalidateQueries({ queryKey: ['prescriptions'] })}
          />
        </Col>
      )}
    </Row>
  );
}

function PrescriptionIntakeForm({
  visits,
  inventoryItems,
  onCreated,
}: {
  visits: Array<{ id: string; visit_id: string | null; full_name: string; mrn: string }>;
  inventoryItems: InventoryItem[];
  onCreated: () => void;
}) {
  const { session } = useAuth();
  const [visitId, setVisitId] = useState('');
  const [currentDrug, setCurrentDrug] = useState('');
  const [currentQty, setCurrentQty] = useState('');
  const [currentDose, setCurrentDose] = useState('');
  const [items, setItems] = useState<PrescriptionItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async () => {
      const id = crypto.randomUUID();
      const allItems = items.length > 0
        ? items
        : [{ item_code: currentDrug, qty: Number(currentQty) || 1, dose: currentDose }];

      const payload = {
        visit_id: visitId,
        items: allItems,
      };
      await queueWrite(
        'prescriptions',
        'create',
        id,
        payload,
        async () => {
          const localRx: LocalPrescription = {
            id,
            rx_id: null,
            visit_id: visitId,
            admission_id: null,
            items: allItems,
            status: 'pending',
            dispensed_by: null,
            version: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          await db.prescriptions.put(localRx);
        },
        session!,
      );
    },
    onSuccess: () => {
      setVisitId('');
      setCurrentDrug('');
      setCurrentQty('');
      setCurrentDose('');
      setItems([]);
      setError(null);
      onCreated();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create prescription'),
  });

  function handleAddItem() {
    if (!currentDrug) {
      setError('Select a drug');
      return;
    }
    const q = Number(currentQty) || 1;
    setItems([...items, { item_code: currentDrug, qty: q, dose: currentDose }]);
    setCurrentDrug('');
    setCurrentQty('');
    setCurrentDose('');
    setError(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!visitId) {
      setError('Select a visit');
      return;
    }
    const finalItems = items.length > 0
      ? items
      : currentDrug ? [{ item_code: currentDrug, qty: Number(currentQty) || 1, dose: currentDose }] : [];

    if (finalItems.length === 0) {
      setError('Add at least one drug item');
      return;
    }
    createMutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Create prescription" className="card" style={{ padding: '1.25rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
      <h2 style={{ fontSize: '1.1rem', margin: '0 0 12px', color: 'var(--color-primary-dark)' }}>
        Prescribe Medication
      </h2>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="rx-visit" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
          Visit
        </label>
        <select
          id="rx-visit"
          value={visitId}
          onChange={(e) => setVisitId(e.target.value)}
          style={{ width: '100%', padding: '8px 11px', border: '1px solid #d9d9d9', borderRadius: 6, fontSize: 14, background: '#fff' }}
        >
          <option value="">Select a visit…</option>
          {visits.map((v) => (
            <option key={v.id} value={v.id}>
              {v.mrn} — {v.full_name} ({v.visit_id ?? 'Local draft'})
            </option>
          ))}
        </select>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="rx-drug" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
          Drug
        </label>
        <select
          id="rx-drug"
          value={currentDrug}
          onChange={(e) => setCurrentDrug(e.target.value)}
          style={{ width: '100%', padding: '8px 11px', border: '1px solid #d9d9d9', borderRadius: 6, fontSize: 14, background: '#fff' }}
        >
          <option value="">Select drug…</option>
          {inventoryItems.map((inv) => (
            <option key={inv.id} value={inv.item_code}>
              {inv.item_code} — {inv.name} (Stock: {inv.stock_qty})
            </option>
          ))}
        </select>
      </div>

      <Row gutter={8} style={{ marginBottom: 12 }}>
        <Col span={10}>
          <label htmlFor="rx-qty" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
            Qty
          </label>
          <Input
            id="rx-qty"
            type="number"
            min={1}
            value={currentQty}
            onChange={(e) => setCurrentQty(e.target.value)}
            placeholder="Qty"
          />
        </Col>
        <Col span={14}>
          <label htmlFor="rx-dose" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
            Dose
          </label>
          <Input
            id="rx-dose"
            value={currentDose}
            onChange={(e) => setCurrentDose(e.target.value)}
            placeholder="e.g. 1 tab BID"
          />
        </Col>
      </Row>

      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          aria-label="Add item"
          onClick={handleAddItem}
          style={{
            width: '100%',
            padding: '6px 12px',
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 500,
            fontSize: '0.85rem',
            color: '#0f4c81',
          }}
        >
          Add item
        </button>
      </div>


      {items.length > 0 && (
        <div style={{ background: '#f8fafc', padding: 8, borderRadius: 6, marginBottom: 12 }}>
          <Text strong style={{ fontSize: '0.8rem' }}>Added Items ({items.length}):</Text>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.8rem' }}>
            {items.map((i, idx) => (
              <li key={idx}>
                {i.item_code} x {i.qty} — {i.dose}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <Alert message={error} type="error" showIcon style={{ marginBottom: 12 }} />}

      <Button type="primary" htmlType="submit" loading={createMutation.isPending} style={{ width: '100%' }}>
        Submit prescription
      </Button>
    </form>
  );
}

function StockBatchesTab() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [searchText, setSearchText] = useState('');

  const batchesQuery = useQuery({
    queryKey: ['pharmacy', 'batches'],
    queryFn: () => getBatches(session!.token),
    enabled: Boolean(session),
  });

  const inventoryQuery = useQuery({
    queryKey: ['inventory', 'list', searchText],
    queryFn: () => listInventory(session!.token, searchText || undefined),
    enabled: Boolean(session),
  });

  const adjustMutation = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      adjustStock(session!.token, id, delta),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'batches'] });
    },
  });

  const batches = batchesQuery.data ?? [];
  const inventory = inventoryQuery.data ?? [];

  const columns = [
    { title: 'Item Code', dataIndex: 'item_code', key: 'item_code' },
    { title: 'Item Name', dataIndex: 'item_name', key: 'item_name' },
    { title: 'Batch Number', dataIndex: 'batch_number', key: 'batch_number' },
    { title: 'Location Store', dataIndex: 'store_name', key: 'store_name', render: (val: string) => val || 'Main Store' },
    {
      title: 'Expiry Date',
      dataIndex: 'expiry_date',
      key: 'expiry_date',
      render: (val: string, record: ItemBatch) => {
        let tagColor = 'green';
        if (record.expiry_band === 'expired') tagColor = 'error';
        else if (record.expiry_band === 'red') tagColor = 'volcano';
        else if (record.expiry_band === 'orange') tagColor = 'orange';
        else if (record.expiry_band === 'amber') tagColor = 'gold';
        return (
          <Space>
            <span>{val}</span>
            <Tag color={tagColor}>{record.expiry_band.toUpperCase()}</Tag>
          </Space>
        );
      },
    },
    { title: 'Stock Qty', dataIndex: 'stock_qty', key: 'stock_qty', render: (val: number) => <strong>{val}</strong> },
    { title: 'Cost / MRP', key: 'pricing', render: (_: any, r: ItemBatch) => `Cost: ${r.cost_price} / MRP: ${r.selling_price}` },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (val: string) => <Tag color={val === 'available' ? 'success' : 'default'}>{val.toUpperCase()}</Tag>,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Card style={{ borderRadius: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Title level={4} style={{ margin: 0, color: '#0f4c81' }}>Item Master & Stock Overview</Title>
          <Input
            id="stock-search"
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="Search items by code or name…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 320 }}
            allowClear
          />
        </div>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          {inventory.map((item) => (
            <Col xs={24} sm={12} md={8} key={item.id}>
              <Card size="small" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text strong>{item.name}</Text>
                  <Tag color={item.stock_qty <= item.reorder_level ? 'error' : 'blue'}>
                    {item.stock_qty} {item.unit}s
                  </Tag>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
                  Code: {item.item_code} | Reorder level: {item.reorder_level} {item.unit}s
                </div>
                {permissions.includes('inventory:adjust') && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <Button size="small" onClick={() => adjustMutation.mutate({ id: item.id, delta: 10 })}>
                      +10
                    </Button>
                    <Button size="small" onClick={() => adjustMutation.mutate({ id: item.id, delta: 50 })}>
                      +50
                    </Button>
                  </div>
                )}
              </Card>
            </Col>
          ))}
        </Row>
      </Card>

      <Card style={{ borderRadius: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <Title level={4} style={{ margin: 0, color: '#0f4c81' }}>
              Batch-Level Ledger (FEFO Order)
            </Title>
            <Text type="secondary">Real-time batch allocations, location tracking, and expiry sorting.</Text>
          </div>
          <Badge count={batches.length} overflowCount={999} style={{ backgroundColor: '#0f4c81' }} />
        </div>

        <Table
          dataSource={batches}
          columns={columns}
          rowKey="id"
          pagination={{ pageSize: 8, placement: ['bottomEnd'], showSizeChanger: false }}
          loading={batchesQuery.isLoading}
        />
      </Card>
    </div>
  );
}

function SivTab() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [isIndentModalOpen, setIsIndentModalOpen] = useState(false);
  const [isSivModalOpen, setIsSivModalOpen] = useState(false);

  const indentsQuery = useQuery({
    queryKey: ['pharmacy', 'indents'],
    queryFn: () => getIndents(session!.token),
    enabled: Boolean(session),
  });

  const sivsQuery = useQuery({
    queryKey: ['pharmacy', 'sivs'],
    queryFn: () => getSivs(session!.token),
    enabled: Boolean(session),
  });

  const storesQuery = useQuery({
    queryKey: ['pharmacy', 'stores'],
    queryFn: () => getPharmacyStores(session!.token),
    enabled: Boolean(session),
  });

  const receiveMutation = useMutation({
    mutationFn: (id: string) => receiveSiv(session!.token, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'sivs'] });
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'batches'] });
    },
  });

  const indents = indentsQuery.data ?? [];
  const sivs = sivsQuery.data ?? [];
  const stores = storesQuery.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Title level={4} style={{ margin: 0, color: '#0f4c81' }}>Stock Issue Vouchers (SIV) & Ward Indents</Title>
          <Text type="secondary">Internal multi-store requisitions, in-transit dispatch, and ward receipt acknowledgement.</Text>
        </div>
        <Space>
          <Button icon={<PlusOutlined />} onClick={() => setIsIndentModalOpen(true)}>
            Raise Store Indent
          </Button>
          <Button type="primary" icon={<SendOutlined />} onClick={() => setIsSivModalOpen(true)}>
            Create SIV Voucher
          </Button>
        </Space>
      </div>

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={12}>
          <Card title="Ward & Counter Indents (Requisitions)" style={{ borderRadius: 8 }}>
            {indents.length === 0 ? (
              <Text type="secondary">No active indents.</Text>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {indents.map((ind) => (
                  <li key={ind.id} style={{ padding: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Text strong>{ind.indent_number}</Text>
                      <Tag color={ind.status === 'fulfilled' ? 'success' : 'processing'}>{ind.status.toUpperCase()}</Tag>
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: 4 }}>
                      From: {ind.source_store_name ?? 'Ward'} $\rightarrow$ To: {ind.destination_store_name ?? 'Main Store'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
                      Items: {ind.items.map((i) => `${i.item_code} (${i.requested_qty} ${i.unit})`).join(', ')}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Stock Issue Vouchers (In-Transit & Completed)" style={{ borderRadius: 8 }}>
            {sivs.length === 0 ? (
              <Text type="secondary">No stock issue vouchers issued yet.</Text>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {sivs.map((siv) => (
                  <li key={siv.id} style={{ padding: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text strong>{siv.siv_number}</Text>
                      <Tag color={siv.status === 'received' ? 'success' : 'warning'}>
                        {siv.status === 'in_transit' ? 'IN TRANSIT' : siv.status.toUpperCase()}
                      </Tag>
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: 4 }}>
                      {siv.from_store_name ?? 'Main Store'} $\rightarrow$ {siv.to_store_name ?? 'Destination'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
                      Lines: {siv.lines.map((l) => `${l.item_code} [${l.batch_number}]: ${l.quantity_issued}`).join(', ')}
                    </div>
                    {siv.status === 'in_transit' && (
                      <div style={{ marginTop: 8 }}>
                        <Button
                          type="primary"
                          size="small"
                          icon={<InboxOutlined />}
                          onClick={() => receiveMutation.mutate(siv.id)}
                          loading={receiveMutation.isPending}
                        >
                          Acknowledge & Accept Receipt
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Col>
      </Row>

      <CreateIndentModal
        open={isIndentModalOpen}
        onClose={() => setIsIndentModalOpen(false)}
        stores={stores}
        onCreated={() => {
          setIsIndentModalOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'indents'] });
        }}
      />

      <CreateSivModal
        open={isSivModalOpen}
        onClose={() => setIsSivModalOpen(false)}
        stores={stores}
        onCreated={() => {
          setIsSivModalOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'sivs'] });
          void queryClient.invalidateQueries({ queryKey: ['pharmacy', 'batches'] });
        }}
      />
    </div>
  );
}

function CreateIndentModal({
  open,
  onClose,
  stores,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  stores: any[];
  onCreated: () => void;
}) {
  const { session } = useAuth();
  const [sourceStoreId, setSourceStoreId] = useState('');
  const [itemCode, setItemCode] = useState('DRUG-0001');
  const [qty, setQty] = useState(50);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createIndent(session!.token, {
        source_store_id: sourceStoreId,
        priority: 'routine',
        items: [{ item_code: itemCode, requested_qty: qty, unit: 'units' }],
      }),
    onSuccess: () => {
      setError(null);
      onCreated();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to raise indent'),
  });

  return (
    <Modal
      title="Raise Store Indent (Internal Requisition)"
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (!sourceStoreId) {
          setError('Select your ward / destination store');
          return;
        }
        mutation.mutate();
      }}
      confirmLoading={mutation.isPending}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <div>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Destination Store (Requesting)</label>
          <select
            value={sourceStoreId}
            onChange={(e) => setSourceStoreId(e.target.value)}
            style={{ width: '100%', padding: '6px 8px', border: '1px solid #d9d9d9', borderRadius: 6 }}
          >
            <option value="">Select store…</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Drug Item Code</label>
          <Input value={itemCode} onChange={(e) => setItemCode(e.target.value)} placeholder="e.g. DRUG-0001" />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Quantity</label>
          <Input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} min={1} />
        </div>
        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}

function CreateSivModal({
  open,
  onClose,
  stores,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  stores: any[];
  onCreated: () => void;
}) {
  const { session } = useAuth();
  const [fromStoreId, setFromStoreId] = useState('');
  const [toStoreId, setToStoreId] = useState('');
  const [itemCode, setItemCode] = useState('DRUG-0001');
  const [batchNumber, setBatchNumber] = useState('AMX-2026-A1');
  const [expiryDate, setExpiryDate] = useState('2027-08-31');
  const [qty, setQty] = useState(25);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createSiv(session!.token, {
        from_store_id: fromStoreId,
        to_store_id: toStoreId,
        lines: [
          {
            item_code: itemCode,
            batch_number: batchNumber,
            expiry_date: expiryDate,
            quantity_issued: qty,
            unit: 'units',
          },
        ],
      }),
    onSuccess: () => {
      setError(null);
      onCreated();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create SIV'),
  });

  return (
    <Modal
      title="Create Stock Issue Voucher (SIV)"
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (!fromStoreId || !toStoreId) {
          setError('Select both source and destination stores');
          return;
        }
        mutation.mutate();
      }}
      confirmLoading={mutation.isPending}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <Row gutter={12}>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>From (Source)</label>
            <select
              value={fromStoreId}
              onChange={(e) => setFromStoreId(e.target.value)}
              style={{ width: '100%', padding: '6px 8px', border: '1px solid #d9d9d9', borderRadius: 6 }}
            >
              <option value="">Select source…</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Col>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>To (Destination)</label>
            <select
              value={toStoreId}
              onChange={(e) => setToStoreId(e.target.value)}
              style={{ width: '100%', padding: '6px 8px', border: '1px solid #d9d9d9', borderRadius: 6 }}
            >
              <option value="">Select destination…</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Drug Item Code</label>
            <Input value={itemCode} onChange={(e) => setItemCode(e.target.value)} />
          </Col>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Batch Number</label>
            <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Expiry Date</label>
            <Input value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} placeholder="YYYY-MM-DD" />
          </Col>
          <Col span={12}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Quantity Issued</label>
            <Input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} min={1} />
          </Col>
        </Row>
        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}

function ExpiryDashboardTab() {
  const { session } = useAuth();
  const expiryQuery = useQuery({
    queryKey: ['pharmacy', 'expiry-dashboard'],
    queryFn: () => getExpiryDashboard(session!.token),
    enabled: Boolean(session),
  });

  const data = expiryQuery.data;
  const summary = data?.summary;
  const batches = data?.batches ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={4}>
          <Card style={{ textAlign: 'center', borderRadius: 8, background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
            <Statistic title="Normal (>180d)" value={summary?.normal ?? 0} valueStyle={{ color: '#16a34a' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={5}>
          <Card style={{ textAlign: 'center', borderRadius: 8, background: '#fefce8', border: '1px solid #fef08a' }}>
            <Statistic title="Amber (90-180d)" value={summary?.amber_180d ?? 0} valueStyle={{ color: '#ca8a04' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={5}>
          <Card style={{ textAlign: 'center', borderRadius: 8, background: '#fff7ed', border: '1px solid #fed7aa' }}>
            <Statistic title="Orange (30-90d)" value={summary?.orange_90d ?? 0} valueStyle={{ color: '#ea580c' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={5}>
          <Card style={{ textAlign: 'center', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca' }}>
            <Statistic title="Red (<30d Alert)" value={summary?.red_30d ?? 0} valueStyle={{ color: '#dc2626' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={5}>
          <Card style={{ textAlign: 'center', borderRadius: 8, background: '#f8fafc', border: '1px solid #cbd5e1' }}>
            <Statistic title="Value at Risk" value={`ETB ${summary?.total_value_at_risk ?? 0}`} valueStyle={{ color: '#0f4c81', fontSize: '1.2rem' }} />
          </Card>
        </Col>
      </Row>

      <Card title="Near-Expiry Batches & Expiry Risk Matrix" style={{ borderRadius: 8 }}>
        <Table
          dataSource={batches}
          rowKey="id"
          pagination={{ pageSize: 8, placement: ['bottomEnd'], showSizeChanger: false }}
          columns={[
            { title: 'Item Code', dataIndex: 'item_code', key: 'item_code' },
            { title: 'Item Name', dataIndex: 'item_name', key: 'item_name' },
            { title: 'Batch Number', dataIndex: 'batch_number', key: 'batch_number' },
            { title: 'Stock Qty', dataIndex: 'stock_qty', key: 'stock_qty' },
            { title: 'Expiry Date', dataIndex: 'expiry_date', key: 'expiry_date' },
            {
              title: 'Days Left',
              dataIndex: 'days_remaining',
              key: 'days_remaining',
              render: (days: number) => (
                <Tag color={days <= 0 ? 'error' : days <= 30 ? 'volcano' : days <= 90 ? 'orange' : 'gold'}>
                  {days <= 0 ? 'EXPIRED' : `${days} days`}
                </Tag>
              ),
            },
            {
              title: 'Action Path',
              key: 'action',
              render: (_: any, r: ItemBatch) => {
                if (r.expiry_band === 'expired') {
                  return <Tag color="error">LOCKED (HARD STOP)</Tag>;
                }
                if (r.expiry_band === 'red' || r.expiry_band === 'orange') {
                  return <Tag color="warning">PRIORITIZE FEFO / RTS</Tag>;
                }
                return <Tag color="success">NORMAL USE</Tag>;
              },
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function PharmacyPage() {
  const [activeTab, setActiveTab] = useState('dispensing');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <Title level={2} style={{ margin: 0, color: 'var(--color-primary-dark)', fontSize: '1.4rem' }}>
            Pharmacy & Store Management
          </Title>
          <Text type="secondary">
            Prescription dispensing, FEFO batch stock ledger, SIV distribution, and expiry management per HMS standards.
          </Text>
        </div>
      </div>

      <AlertsBanner />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        type="card"
        items={[
          {
            key: 'dispensing',
            label: (
              <span>
                <MedicineBoxOutlined style={{ marginRight: 6 }} />
                Prescriptions & Dispensing
              </span>
            ),
            children: <DispensingTab />,
          },
          {
            key: 'stock',
            label: (
              <span>
                <ShopOutlined style={{ marginRight: 6 }} />
                Store & FEFO Batches
              </span>
            ),
            children: <StockBatchesTab />,
          },
          {
            key: 'siv',
            label: (
              <span>
                <SendOutlined style={{ marginRight: 6 }} />
                Stock Issue Vouchers (SIV)
              </span>
            ),
            children: <SivTab />,
          },
          {
            key: 'expiry',
            label: (
              <span>
                <WarningOutlined style={{ marginRight: 6 }} />
                Expiry Date & Recall Monitor
              </span>
            ),
            children: <ExpiryDashboardTab />,
          },
        ]}
      />
    </div>
  );
}
