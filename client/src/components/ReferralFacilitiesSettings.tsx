import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import {
  createReferralFacility,
  deleteReferralFacility,
  listReferralFacilities,
  updateReferralFacility,
  type ReferralFacility,
} from '../api/referrals';
import { ApiError } from '../lib/api';

const { Text, Title } = Typography;

const FACILITY_TYPES = [
  { value: 'Hospital', label: 'Hospital' },
  { value: 'Specialized Hospital', label: 'Specialized Hospital' },
  { value: 'Health Center', label: 'Health Center' },
  { value: 'Clinic', label: 'Clinic' },
  { value: 'Diagnostic Center', label: 'Diagnostic Center' },
];

export function ReferralFacilitiesSettings() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const token = session?.token ?? '';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReferralFacility | null>(null);
  const [name, setName] = useState('');
  const [facilityType, setFacilityType] = useState('Hospital');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [active, setActive] = useState(true);

  const facilitiesQuery = useQuery({
    queryKey: ['referral-facilities'],
    queryFn: () => listReferralFacilities(token),
    enabled: Boolean(token),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['referral-facilities'] });

  const createMutation = useMutation({
    mutationFn: (input: { name: string; facility_type?: string; phone?: string; address?: string }) =>
      createReferralFacility(token, input),
    onSuccess: () => {
      setModalOpen(false);
      message.success('Referral facility added');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to add facility'),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { name?: string; facility_type?: string; phone?: string | null; address?: string | null; active?: boolean };
    }) => updateReferralFacility(token, id, patch),
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      message.success('Referral facility updated');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to update facility'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteReferralFacility(token, id),
    onSuccess: () => {
      message.success('Referral facility removed');
      invalidate();
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to remove facility'),
  });

  function openCreate() {
    setEditing(null);
    setName('');
    setFacilityType('Hospital');
    setPhone('');
    setAddress('');
    setActive(true);
    setModalOpen(true);
  }

  function openEdit(item: ReferralFacility) {
    setEditing(item);
    setName(item.name);
    setFacilityType(item.facility_type || 'Hospital');
    setPhone(item.phone ?? '');
    setAddress(item.address ?? '');
    setActive(item.active);
    setModalOpen(true);
  }

  function handleSave() {
    if (!name.trim()) {
      message.error('Facility name is required');
      return;
    }
    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        patch: {
          name: name.trim(),
          facility_type: facilityType,
          phone: phone.trim() || null,
          address: address.trim() || null,
          active,
        },
      });
    } else {
      createMutation.mutate({
        name: name.trim(),
        facility_type: facilityType,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });
    }
  }

  const facilities = facilitiesQuery.data ?? [];

  return (
    <Card
      size="small"
      title={
        <Space>
          <SendOutlined style={{ color: 'var(--color-primary)' }} />
          <Title level={5} style={{ margin: 0 }}>
            Referral Facilities ({facilities.length})
          </Title>
        </Space>
      }
      extra={
        <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openCreate}>
          Add Facility
        </Button>
      }
    >
      <Table
        dataSource={facilities}
        rowKey="id"
        size="small"
        loading={facilitiesQuery.isLoading}
        pagination={{ pageSize: 8, placement: ['bottomEnd'], showSizeChanger: false }}
        columns={[
          { title: 'Facility Name', dataIndex: 'name', key: 'name', render: (v: string) => <strong>{v}</strong> },
          {
            title: 'Type',
            dataIndex: 'facility_type',
            key: 'facility_type',
            render: (v: string) => <Tag color="blue">{v}</Tag>,
          },
          { title: 'Phone', dataIndex: 'phone', key: 'phone', render: (v: string | null) => v || <Text type="secondary">—</Text> },
          { title: 'Address', dataIndex: 'address', key: 'address', render: (v: string | null) => v || <Text type="secondary">—</Text> },
          {
            title: 'Status',
            dataIndex: 'active',
            key: 'active',
            render: (v: boolean) => (v ? <Tag color="success">Active</Tag> : <Tag>Inactive</Tag>),
          },
          {
            title: 'Actions',
            key: 'actions',
            render: (_: unknown, item: ReferralFacility) => (
              <Space size="small">
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(item)} />
                <Popconfirm
                  title={`Delete ${item.name}?`}
                  onConfirm={() => deleteMutation.mutate(item.id)}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Referral Facility' : 'Add Referral Facility'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Facility Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Black Lion Specialized Hospital"
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Facility Type</label>
            <Select
              style={{ width: '100%' }}
              value={facilityType}
              onChange={setFacilityType}
              options={FACILITY_TYPES}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Phone</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +251 11 551 1211"
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Address / City</label>
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Addis Ababa"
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
