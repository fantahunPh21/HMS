import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, DollarOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { ServiceFee, ServiceFeeCategory } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import {
  createServiceFee,
  deleteServiceFee,
  listServiceFees,
  updateServiceFee,
} from '../api/settings';
import { ApiError } from '../lib/api';

const { Text, Title } = Typography;

const FEE_CATEGORIES: Array<{ value: ServiceFeeCategory; label: string }> = [
  { value: 'lab', label: 'Lab Test' },
  { value: 'procedure', label: 'Procedure / Nursing' },
  { value: 'bed', label: 'IPD Bed / Ward' },
  { value: 'registration', label: 'Registration' },
  { value: 'consultation', label: 'Consultation' },
  { value: 'other', label: 'Other Service' },
];

const CATEGORY_COLORS: Record<ServiceFeeCategory, string> = {
  lab: 'purple',
  procedure: 'cyan',
  bed: 'blue',
  registration: 'geekblue',
  consultation: 'green',
  other: 'default',
};

export function ServiceFeesSettings({ currencyCode = 'ETB' }: { currencyCode?: string }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const token = session?.token ?? '';

  const [categoryFilter, setCategoryFilter] = useState<'all' | ServiceFeeCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceFee | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceFeeCategory>('lab');
  const [price, setPrice] = useState<number>(100);
  const [active, setActive] = useState(true);

  const feesQuery = useQuery({
    queryKey: ['service-fees'],
    queryFn: () => listServiceFees(token),
    enabled: Boolean(token),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['service-fees'] });

  const createMutation = useMutation({
    mutationFn: (input: {
      service_code: string;
      service_name: string;
      category: ServiceFeeCategory;
      unit_price: number;
    }) => createServiceFee(token, input),
    onSuccess: () => {
      setModalOpen(false);
      message.success('Service fee added');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to add fee'),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Pick<ServiceFee, 'service_code' | 'service_name' | 'category' | 'unit_price' | 'active'>>;
    }) => updateServiceFee(token, id, patch),
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      message.success('Service fee updated');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to update fee'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteServiceFee(token, id),
    onSuccess: () => {
      message.success('Service fee deleted');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to delete fee'),
  });

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setCategory(categoryFilter === 'all' ? 'lab' : categoryFilter);
    setPrice(100);
    setActive(true);
    setModalOpen(true);
  }

  function openEdit(item: ServiceFee) {
    setEditing(item);
    setCode(item.service_code);
    setName(item.service_name);
    setCategory(item.category);
    setPrice(item.unit_price);
    setActive(item.active);
    setModalOpen(true);
  }

  function handleSave() {
    if (!code.trim() || !name.trim()) {
      message.error('Service code and name are required');
      return;
    }
    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        patch: {
          service_code: code.trim(),
          service_name: name.trim(),
          category,
          unit_price: price,
          active,
        },
      });
    } else {
      createMutation.mutate({
        service_code: code.trim(),
        service_name: name.trim(),
        category,
        unit_price: price,
      });
    }
  }

  const fees = (feesQuery.data ?? []).filter((f) =>
    categoryFilter === 'all' ? true : f.category === categoryFilter,
  );

  return (
    <Card
      size="small"
      title={
        <Space>
          <DollarOutlined style={{ color: 'var(--color-primary)' }} />
          <Title level={5} style={{ margin: 0 }}>
            Lab Tests &amp; Other Service Fees ({fees.length})
          </Title>
        </Space>
      }
      extra={
        <Space size="small">
          <Select
            size="small"
            value={categoryFilter}
            onChange={setCategoryFilter}
            style={{ width: 160 }}
            options={[{ value: 'all', label: 'All Categories' }, ...FEE_CATEGORIES]}
          />
          <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openCreate}>
            Add Fee
          </Button>
        </Space>
      }
    >
      <Table
        dataSource={fees}
        rowKey="id"
        size="small"
        loading={feesQuery.isLoading}
        pagination={{ pageSize: 8, placement: ['bottomEnd'], showSizeChanger: false }}
        columns={[
          { title: 'Code', dataIndex: 'service_code', key: 'service_code', render: (v: string) => <strong>{v}</strong> },
          { title: 'Service / Test Name', dataIndex: 'service_name', key: 'service_name' },
          {
            title: 'Category',
            dataIndex: 'category',
            key: 'category',
            render: (cat: ServiceFeeCategory) => (
              <Tag color={CATEGORY_COLORS[cat] ?? 'default'}>{cat.toUpperCase()}</Tag>
            ),
          },
          {
            title: `Price (${currencyCode})`,
            dataIndex: 'unit_price',
            key: 'unit_price',
            render: (v: number) => <strong>{Number(v).toFixed(2)}</strong>,
          },
          {
            title: 'Status',
            dataIndex: 'active',
            key: 'active',
            render: (v: boolean) => (v ? <Tag color="success">Active</Tag> : <Tag>Inactive</Tag>),
          },
          {
            title: 'Actions',
            key: 'actions',
            render: (_: unknown, item: ServiceFee) => (
              <Space size="small">
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(item)} />
                <Popconfirm title={`Delete ${item.service_name}?`} onConfirm={() => deleteMutation.mutate(item.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        title={editing ? `Edit Fee: ${editing.service_code}` : 'Add Service / Lab Fee'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Service / Test Code</label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. CBC or PROC-DRESS"
            />
            <Text type="secondary" style={{ fontSize: '0.75rem' }}>
              For lab tests, match the test code (e.g. CBC, MALARIA-RDT, URINALYSIS).
            </Text>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Service / Test Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Complete Blood Count"
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Category</label>
            <Select
              style={{ width: '100%' }}
              value={category}
              onChange={setCategory}
              options={FEE_CATEGORIES}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>
              Unit Price ({currencyCode})
            </label>
            <InputNumber
              style={{ width: '100%' }}
              min={0}
              step={5}
              value={price}
              onChange={(v) => setPrice(v ?? 0)}
            />
          </div>
          {editing && (
            <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)}>
              Active
            </Checkbox>
          )}
        </div>
      </Modal>
    </Card>
  );
}
