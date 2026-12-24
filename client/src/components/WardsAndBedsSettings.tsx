import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, EditOutlined, HomeOutlined, PlusOutlined } from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import { createBed, deleteBed, listWard, updateBed, type Bed } from '../api/beds';
import {
  createDepartment,
  listDepartments,
  updateDepartment,
  type Department,
} from '../api/departments';
import { StatusBadge } from './StatusBadge';
import { ApiError } from '../lib/api';

const { Text, Title } = Typography;

const BED_TIERS = [
  { value: 'general', label: 'General' },
  { value: 'semi_private', label: 'Semi-Private' },
  { value: 'private', label: 'Private' },
  { value: 'icu', label: 'ICU' },
];

export function WardsAndBedsSettings() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const token = session?.token ?? '';

  const [newWardName, setNewWardName] = useState('');
  const [editingWard, setEditingWard] = useState<Department | null>(null);
  const [editingWardName, setEditingWardName] = useState('');

  const [bedModalOpen, setBedModalOpen] = useState(false);
  const [editingBed, setEditingBed] = useState<Bed | null>(null);
  const [bedCode, setBedCode] = useState('');
  const [bedWardId, setBedWardId] = useState<string | undefined>(undefined);
  const [bedTier, setBedTier] = useState('general');
  const [bedIsolation, setBedIsolation] = useState(false);
  const [bedStatus, setBedStatus] = useState<'available' | 'needs_cleaning' | 'maintenance'>('available');

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => listDepartments(token),
    enabled: Boolean(token),
  });

  const bedsQuery = useQuery({
    queryKey: ['beds'],
    queryFn: () => listWard(token),
    enabled: Boolean(token),
  });

  const wards = (departmentsQuery.data ?? []).filter((d) => d.type === 'Ward');
  const beds = bedsQuery.data ?? [];

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['departments'] });
    void queryClient.invalidateQueries({ queryKey: ['beds'] });
    void queryClient.invalidateQueries({ queryKey: ['ward-beds'] });
  };

  const createWardMutation = useMutation({
    mutationFn: (name: string) => createDepartment(token, { name, type: 'Ward' }),
    onSuccess: () => {
      setNewWardName('');
      message.success('Ward added');
      invalidateAll();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to add ward'),
  });

  const updateWardMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateDepartment(token, id, { name }),
    onSuccess: () => {
      setEditingWard(null);
      message.success('Ward updated');
      invalidateAll();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to update ward'),
  });

  const createBedMutation = useMutation({
    mutationFn: (input: { bed_id: string; ward_id: string; tier: string; is_isolation: boolean }) =>
      createBed(token, input),
    onSuccess: () => {
      setBedModalOpen(false);
      message.success('Bed created');
      invalidateAll();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to create bed'),
  });

  const updateBedMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: {
        bed_id?: string;
        ward_id?: string;
        tier?: string;
        is_isolation?: boolean;
        status?: 'available' | 'needs_cleaning' | 'maintenance';
      };
    }) => updateBed(token, id, patch),
    onSuccess: () => {
      setBedModalOpen(false);
      setEditingBed(null);
      message.success('Bed updated');
      invalidateAll();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to update bed'),
  });

  const deleteBedMutation = useMutation({
    mutationFn: (id: string) => deleteBed(token, id),
    onSuccess: () => {
      message.success('Bed deleted');
      invalidateAll();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to delete bed'),
  });

  function openCreateBed() {
    setEditingBed(null);
    setBedCode('');
    setBedWardId(wards[0]?.id);
    setBedTier('general');
    setBedIsolation(false);
    setBedStatus('available');
    setBedModalOpen(true);
  }

  function openEditBed(bed: Bed) {
    setEditingBed(bed);
    setBedCode(bed.bed_id);
    setBedWardId(bed.ward_id ?? undefined);
    setBedTier(bed.tier ?? 'general');
    setBedIsolation(Boolean(bed.is_isolation));
    setBedStatus(
      bed.status === 'needs_cleaning' || bed.status === 'maintenance' ? bed.status : 'available',
    );
    setBedModalOpen(true);
  }

  function handleSaveBed() {
    if (!bedCode.trim() || !bedWardId) {
      message.error('Bed ID and Ward are required');
      return;
    }
    if (editingBed) {
      updateBedMutation.mutate({
        id: editingBed.id,
        patch: {
          bed_id: bedCode.trim(),
          ...(editingBed.status !== 'occupied' ? { ward_id: bedWardId, status: bedStatus } : {}),
          tier: bedTier,
          is_isolation: bedIsolation,
        },
      });
    } else {
      createBedMutation.mutate({
        bed_id: bedCode.trim(),
        ward_id: bedWardId,
        tier: bedTier,
        is_isolation: bedIsolation,
      });
    }
  }

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={8}>
        <Card
          size="small"
          title={
            <Space>
              <HomeOutlined style={{ color: 'var(--color-primary)' }} />
              <span>Wards ({wards.length})</span>
            </Space>
          }
        >
          <Space.Compact style={{ width: '100%', marginBottom: 12 }}>
            <Input
              placeholder="New ward name (e.g. Medical Ward)"
              value={newWardName}
              onChange={(e) => setNewWardName(e.target.value)}
            />
            <Button
              type="primary"
              icon={<PlusOutlined />}
              loading={createWardMutation.isPending}
              onClick={() => {
                if (!newWardName.trim()) return;
                createWardMutation.mutate(newWardName.trim());
              }}
            >
              Add
            </Button>
          </Space.Compact>

          <ul>
            {wards.map((w) => (
              <li key={w.id}>
                <span>
                  <strong>{w.name}</strong>{' '}
                  <Text type="secondary" style={{ fontSize: '0.78rem' }}>
                    ({beds.filter((b) => b.ward_id === w.id).length} beds)
                  </Text>
                </span>
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setEditingWard(w);
                    setEditingWardName(w.name);
                  }}
                >
                  Rename
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </Col>

      <Col xs={24} lg={16}>
        <Card
          size="small"
          title={<Title level={5} style={{ margin: 0 }}>Hospital Beds ({beds.length})</Title>}
          extra={
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={openCreateBed}
              disabled={wards.length === 0}
            >
              Add Bed
            </Button>
          }
        >
          <Table
            dataSource={beds}
            rowKey="id"
            size="small"
            loading={bedsQuery.isLoading}
            pagination={{ pageSize: 8, placement: ['bottomEnd'], showSizeChanger: false }}
            columns={[
              { title: 'Bed ID', dataIndex: 'bed_id', key: 'bed_id', render: (v: string) => <strong>{v}</strong> },
              { title: 'Ward', dataIndex: 'ward_name', key: 'ward_name', render: (v: string | null) => v ?? '—' },
              {
                title: 'Tier',
                dataIndex: 'tier',
                key: 'tier',
                render: (t?: string) => <Tag>{(t ?? 'general').replace('_', ' ').toUpperCase()}</Tag>,
              },
              {
                title: 'Isolation',
                dataIndex: 'is_isolation',
                key: 'is_isolation',
                render: (iso?: boolean) => (iso ? <Tag color="purple">Isolation</Tag> : <Text type="secondary">No</Text>),
              },
              {
                title: 'Status',
                dataIndex: 'status',
                key: 'status',
                render: (s: string) => <StatusBadge status={s} />,
              },
              {
                title: 'Actions',
                key: 'actions',
                render: (_: unknown, bed: Bed) => (
                  <Space size="small">
                    <Button size="small" icon={<EditOutlined />} onClick={() => openEditBed(bed)} />
                    <Popconfirm
                      title={`Delete bed ${bed.bed_id}?`}
                      disabled={bed.status === 'occupied'}
                      onConfirm={() => deleteBedMutation.mutate(bed.id)}
                    >
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        disabled={bed.status === 'occupied'}
                      />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      </Col>

      <Modal
        open={Boolean(editingWard)}
        title="Rename Ward"
        onCancel={() => setEditingWard(null)}
        onOk={() => {
          if (editingWard && editingWardName.trim()) {
            updateWardMutation.mutate({ id: editingWard.id, name: editingWardName.trim() });
          }
        }}
        confirmLoading={updateWardMutation.isPending}
      >
        <Input
          value={editingWardName}
          onChange={(e) => setEditingWardName(e.target.value)}
          placeholder="Ward name"
        />
      </Modal>

      <Modal
        open={bedModalOpen}
        title={editingBed ? `Edit Bed ${editingBed.bed_id}` : 'Add Bed'}
        onCancel={() => setBedModalOpen(false)}
        onOk={handleSaveBed}
        confirmLoading={createBedMutation.isPending || updateBedMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Bed Code</label>
            <Input
              value={bedCode}
              onChange={(e) => setBedCode(e.target.value)}
              placeholder="e.g. MW-05"
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Ward</label>
            <Select
              style={{ width: '100%' }}
              value={bedWardId}
              disabled={editingBed?.status === 'occupied'}
              onChange={setBedWardId}
              options={wards.map((w) => ({ value: w.id, label: w.name }))}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Tier</label>
            <Select
              style={{ width: '100%' }}
              value={bedTier}
              onChange={setBedTier}
              options={BED_TIERS}
            />
          </div>
          {editingBed && editingBed.status !== 'occupied' && (
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Status</label>
              <Select
                style={{ width: '100%' }}
                value={bedStatus}
                onChange={setBedStatus}
                options={[
                  { value: 'available', label: 'Available' },
                  { value: 'needs_cleaning', label: 'Needs Cleaning' },
                  { value: 'maintenance', label: 'Maintenance' },
                ]}
              />
            </div>
          )}
          <Checkbox checked={bedIsolation} onChange={(e) => setBedIsolation(e.target.checked)}>
            Isolation Bed
          </Checkbox>
        </div>
      </Modal>
    </Row>
  );
}
