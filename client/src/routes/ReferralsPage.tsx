import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Col, Descriptions, Empty, Input, Row, Space, Tag, Typography } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  SearchOutlined,
  SendOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { COMMON_REFERRAL_FACILITIES, type ReferralDirection, type ReferralStatus } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { searchPatients, type Patient } from '../api/patients';
import {
  createReferral,
  listReferralFacilities,
  listReferrals,
  updateReferralStatus,
  type CreateReferralInput,
  type Referral,
} from '../api/referrals';
import { ApiError } from '../lib/api';

const { Text, Title } = Typography;

function CreateReferralPanel({ onCreated }: { onCreated: () => void }) {
  const { session } = useAuth();
  const [direction, setDirection] = useState<ReferralDirection>('out');
  const [searchText, setSearchText] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [facility, setFacility] = useState('');
  const [reason, setReason] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState('');
  const [error, setError] = useState<string | null>(null);

  const trimmed = searchText.trim();
  const patientsQuery = useQuery({
    queryKey: ['patients', 'search', trimmed],
    queryFn: () => searchPatients(session!.token, { name: trimmed }),
    enabled: Boolean(session) && trimmed.length >= 2,
  });

  const facilitiesQuery = useQuery({
    queryKey: ['referral-facilities'],
    queryFn: () => listReferralFacilities(session!.token),
    enabled: Boolean(session),
  });

  const facilityOptions =
    facilitiesQuery.data && facilitiesQuery.data.length > 0
      ? facilitiesQuery.data.filter((f) => f.active).map((f) => f.name)
      : [...COMMON_REFERRAL_FACILITIES];

  const createMutation = useMutation({
    mutationFn: (input: CreateReferralInput) => createReferral(session!.token, input),
    onSuccess: () => {
      setSelectedPatient(null);
      setSearchText('');
      setFacility('');
      setReason('');
      setClinicalSummary('');
      setError(null);
      onCreated();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to create referral'),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedPatient) {
      setError('Select a patient');
      return;
    }
    if (!facility.trim()) {
      setError('Enter the facility');
      return;
    }

    const fullReason =
      direction === 'out' && clinicalSummary.trim()
        ? `${reason.trim()} | Clinical Summary: ${clinicalSummary.trim()}`
        : reason.trim();

    createMutation.mutate({
      patient_id: selectedPatient.id,
      direction,
      facility: facility.trim(),
      reason: fullReason || undefined,
    });
  }

  return (
    <Card
      title={
        <Space>
          <SendOutlined style={{ color: 'var(--color-primary)' }} />
          <span>New Referral</span>
        </Space>
      }
    >
      <form
        onSubmit={handleSubmit}
        aria-label="Create referral"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
      >
        <div>
          <label
            htmlFor="referral-direction"
            style={{ display: 'block', marginBottom: 6, fontWeight: 600, fontSize: '0.85rem' }}
          >
            Direction
          </label>
          <div className="segmented" id="referral-direction">
            <button
              type="button"
              className={direction === 'out' ? 'active' : undefined}
              onClick={() => setDirection('out')}
            >
              Outbound
            </button>
            <button
              type="button"
              className={direction === 'in' ? 'active' : undefined}
              onClick={() => setDirection('in')}
            >
              Inbound
            </button>
          </div>
        </div>

        {!selectedPatient ? (
          <div>
            <label
              htmlFor="referral-patient-search"
              style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
            >
              Find patient (name or MRN)
            </label>
            <Input
              id="referral-patient-search"
              type="search"
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Type at least 2 characters…"
              allowClear
            />
            {patientsQuery.data && patientsQuery.data.length > 0 && (
              <ul style={{ marginTop: 8 }}>
                {patientsQuery.data.map((patient) => (
                  <li key={patient.id}>
                    <button
                      type="button"
                      className="list-row-button"
                      onClick={() => setSelectedPatient(patient)}
                    >
                      <Tag color="blue" style={{ margin: 0 }}>
                        {patient.mrn}
                      </Tag>
                      <span>{patient.full_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div
            style={{
              padding: '10px 12px',
              background: '#f0f7ff',
              border: '1px solid #bae0ff',
              borderRadius: 8,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div>
              <Text type="secondary" style={{ fontSize: '0.78rem', display: 'block' }}>
                Selected Patient
              </Text>
              <strong>{selectedPatient.mrn}</strong> — {selectedPatient.full_name}
            </div>
            <Button size="small" onClick={() => setSelectedPatient(null)}>
              Change
            </Button>
          </div>
        )}

        <div>
          <label
            htmlFor="referral-facility"
            style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
          >
            {direction === 'out' ? 'Receiving Facility' : 'Originating Facility'}
          </label>
          <Input
            id="referral-facility"
            list="ethiopia-facilities"
            value={facility}
            onChange={(e) => setFacility(e.target.value)}
            placeholder="e.g. Tikur Anbessa Specialized Hospital"
          />
          <datalist id="ethiopia-facilities">
            {facilityOptions.map((fac) => (
              <option key={fac} value={fac} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="referral-reason"
            style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
          >
            Reason{direction === 'out' ? ' / Indication' : ' / Transfer Notes'}
          </label>
          <Input
            id="referral-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              direction === 'out'
                ? 'e.g. Specialized neurosurgery / ICU admission required'
                : 'Reason for transfer from referring facility…'
            }
          />
        </div>

        {direction === 'out' && (
          <div>
            <label
              htmlFor="referral-summary"
              style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
            >
              Clinical Summary / Treatments Given
            </label>
            <Input.TextArea
              id="referral-summary"
              rows={3}
              value={clinicalSummary}
              onChange={(e) => setClinicalSummary(e.target.value)}
              placeholder="Brief summary of vitals, diagnosis, and medications given prior to transfer…"
            />
          </div>
        )}

        {error && <Alert message={error} type="error" showIcon role="alert" />}

        <div>
          <Button
            type="primary"
            htmlType="submit"
            icon={<SendOutlined />}
            aria-label={direction === 'out' ? 'Create Outbound Referral' : 'Log Inbound Referral'}
            loading={createMutation.isPending}
            disabled={createMutation.isPending}
            size="large"
            block
          >
            {createMutation.isPending
              ? 'Saving…'
              : direction === 'out'
                ? 'Create Outbound Referral'
                : 'Log Inbound Referral'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ReferralsPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [directionFilter, setDirectionFilter] = useState<'all' | ReferralDirection>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReferralStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const canRead = permissions.includes('referral:read');
  const canCreate = permissions.includes('referral:create');
  const canUpdate = permissions.includes('referral:update');

  const referralsQuery = useQuery({
    queryKey: ['referrals'],
    queryFn: () => listReferrals(session!.token),
    enabled: Boolean(session) && canRead,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ReferralStatus }) =>
      updateReferralStatus(session!.token, id, status),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['referrals'] });
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'Failed to update referral status'),
  });

  if (!canRead) {
    return (
      <Card>
        <Alert
          type="warning"
          showIcon
          message="Referrals"
          description="You do not have permission to view referrals."
        />
      </Card>
    );
  }

  const referrals = referralsQuery.data ?? [];
  const outboundCount = referrals.filter((r) => r.direction === 'out').length;
  const inboundCount = referrals.filter((r) => r.direction === 'in').length;
  const openCount = referrals.filter((r) => r.status === 'open').length;

  const filtered = referrals.filter((r) => {
    if (directionFilter !== 'all' && r.direction !== directionFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return true;
  });
  const selected = referrals.find((r) => r.id === selectedId) ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <Title level={2} style={{ margin: 0, color: 'var(--color-primary-dark)' }}>
            Referrals
          </Title>
          <Text type="secondary">
            Structured referral summaries, receiving facility coordination, and transfer status tracking.
          </Text>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-tile">
          <div className="stat-tile-label">Total Referrals</div>
          <div className="stat-tile-value">{referrals.length}</div>
        </div>
        <div className="stat-tile stat-tile--info">
          <div className="stat-tile-label">Outbound</div>
          <div className="stat-tile-value">{outboundCount}</div>
        </div>
        <div className="stat-tile stat-tile--success">
          <div className="stat-tile-label">Inbound</div>
          <div className="stat-tile-value">{inboundCount}</div>
        </div>
        <div className="stat-tile stat-tile--warning">
          <div className="stat-tile-label">Open Queue</div>
          <div className="stat-tile-value">{openCount}</div>
        </div>
      </div>

      <Row gutter={[16, 16]} align="top">
        {canCreate && (
          <Col xs={24} lg={10}>
            <CreateReferralPanel
              onCreated={() => void queryClient.invalidateQueries({ queryKey: ['referrals'] })}
            />
          </Col>
        )}

        <Col xs={24} lg={canCreate ? 14 : 24}>
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Card
              aria-label="Referrals queue"
              title={
                <Space>
                  <SwapOutlined style={{ color: 'var(--color-primary)' }} />
                  <span>Referrals Queue ({filtered.length})</span>
                </Space>
              }
              extra={
                <Space size="small">
                  <select
                    aria-label="Filter by direction"
                    value={directionFilter}
                    onChange={(e) => setDirectionFilter(e.target.value as 'all' | ReferralDirection)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'white',
                      fontSize: '0.85rem',
                    }}
                  >
                    <option value="all">All directions</option>
                    <option value="out">Outbound</option>
                    <option value="in">Inbound</option>
                  </select>
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | ReferralStatus)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'white',
                      fontSize: '0.85rem',
                    }}
                  >
                    <option value="all">All statuses</option>
                    <option value="open">Open</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </Space>
              }
            >
              {filtered.length === 0 ? (
                <Empty description="No referrals found matching the selected filters." />
              ) : (
                <ul>
                  {filtered.map((ref) => (
                    <li
                      key={ref.id}
                      className={ref.id === selectedId ? 'selected' : undefined}
                    >
                      <button
                        type="button"
                        className="list-row-button"
                        onClick={() => setSelectedId(ref.id)}
                        style={{ flex: 1 }}
                      >
                        <Tag color={ref.direction === 'out' ? 'blue' : 'green'} style={{ margin: 0 }}>
                          {ref.direction === 'out' ? 'Outbound' : 'Inbound'}
                        </Tag>
                        <span>
                          <strong>{ref.referral_id}</strong> — {ref.facility} — {ref.patient_mrn}{' '}
                          {ref.patient_name}
                        </span>
                      </button>
                      <StatusBadge status={ref.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {selected && (
              <ReferralDetail
                referral={selected}
                canUpdate={canUpdate}
                actionError={actionError}
                isUpdating={statusMutation.isPending}
                onMarkCompleted={() =>
                  statusMutation.mutate({ id: selected.id, status: 'completed' })
                }
                onCancel={() => statusMutation.mutate({ id: selected.id, status: 'cancelled' })}
              />
            )}
          </Space>
        </Col>
      </Row>
    </div>
  );
}

function ReferralDetail({
  referral,
  canUpdate,
  actionError,
  isUpdating,
  onMarkCompleted,
  onCancel,
}: {
  referral: Referral;
  canUpdate: boolean;
  actionError: string | null;
  isUpdating: boolean;
  onMarkCompleted: () => void;
  onCancel: () => void;
}) {
  const [indication, clinicalSummary] = referral.reason
    ? referral.reason.split(' | Clinical Summary: ')
    : [undefined, undefined];

  return (
    <Card
      aria-label="Selected referral"
      title={
        <Space>
          <span>{referral.referral_id}</span>
          <Tag color={referral.direction === 'out' ? 'blue' : 'green'}>
            {referral.direction === 'out' ? 'Outbound' : 'Inbound'}
          </Tag>
          <StatusBadge status={referral.status} />
        </Space>
      }
    >
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="Patient">
          <strong>{referral.patient_mrn}</strong> — {referral.patient_name}
        </Descriptions.Item>
        <Descriptions.Item
          label={referral.direction === 'out' ? 'Receiving Facility' : 'Originating Facility'}
        >
          {referral.facility}
        </Descriptions.Item>
        {indication && (
          <Descriptions.Item label="Reason / Indication">{indication}</Descriptions.Item>
        )}
        {clinicalSummary && (
          <Descriptions.Item label="Clinical Summary">{clinicalSummary}</Descriptions.Item>
        )}
      </Descriptions>

      {actionError && (
        <Alert message={actionError} type="error" showIcon role="alert" style={{ marginTop: 12 }} />
      )}

      {canUpdate && referral.status === 'open' && (
        <div className="actions" style={{ marginTop: 16 }}>
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            aria-label="Mark Completed"
            disabled={isUpdating}
            loading={isUpdating}
            onClick={onMarkCompleted}
          >
            Mark Completed
          </Button>
          <Button
            danger
            icon={<CloseCircleOutlined />}
            aria-label="Cancel Referral"
            disabled={isUpdating}
            onClick={onCancel}
          >
            Cancel Referral
          </Button>
        </div>
      )}
    </Card>
  );
}
