import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, Typography } from 'antd';
import { COMMON_REFERRAL_FACILITIES, type ReferralDirection, type ReferralStatus } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { searchPatients, type Patient } from '../api/patients';
import {
  createReferral,
  listReferrals,
  updateReferralStatus,
  type CreateReferralInput,
  type Referral,
} from '../api/referrals';
import { ApiError } from '../lib/api';

const { Text } = Typography;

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
    <form onSubmit={handleSubmit} aria-label="Create referral" className="card" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <h2>New Referral</h2>

      <div>
        <label
          htmlFor="referral-direction"
          style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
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
          <input
            id="referral-patient-search"
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Type at least 2 characters…"
          />
          {patientsQuery.data && patientsQuery.data.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {patientsQuery.data.map((patient) => (
                <li
                  key={patient.id}
                  style={{
                    padding: '8px 12px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 6,
                  }}
                >
                  <button
                    type="button"
                    className="list-row-button"
                    onClick={() => setSelectedPatient(patient)}
                    style={{ cursor: 'pointer' }}
                  >
                    {patient.mrn} — {patient.full_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p>
          Patient: <strong>{selectedPatient.mrn}</strong> — {selectedPatient.full_name}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => setSelectedPatient(null)}
          >
            Change
          </button>
        </p>
      )}

      <div>
        <label
          htmlFor="referral-facility"
          style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
        >
          {direction === 'out' ? 'Receiving Facility' : 'Originating Facility'}
        </label>
        <input
          id="referral-facility"
          list="ethiopia-facilities"
          value={facility}
          onChange={(e) => setFacility(e.target.value)}
          placeholder="e.g. Tikur Anbessa Specialized Hospital"
        />
        <datalist id="ethiopia-facilities">
          {COMMON_REFERRAL_FACILITIES.map((fac) => (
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
        <input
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
          <textarea
            id="referral-summary"
            rows={3}
            value={clinicalSummary}
            onChange={(e) => setClinicalSummary(e.target.value)}
            placeholder="Brief summary of vitals, diagnosis, and medications given prior to transfer…"
          />
        </div>
      )}

      {error && <p role="alert">{error}</p>}

      <div>
        <Button
          type="primary"
          htmlType="submit"
          aria-label={direction === 'out' ? 'Create Outbound Referral' : 'Log Inbound Referral'}
          loading={createMutation.isPending}
          disabled={createMutation.isPending}
          size="large"
        >
          {createMutation.isPending
            ? 'Saving…'
            : direction === 'out'
              ? 'Create Outbound Referral'
              : 'Log Inbound Referral'}
        </Button>
      </div>
    </form>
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
      <div className="card">
        <h1>Referrals</h1>
        <p>You do not have permission to view referrals.</p>
      </div>
    );
  }

  const referrals = referralsQuery.data ?? [];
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
          <h1>Referrals</h1>
          <Text type="secondary">
            Structured referral summaries, receiving facility coordination, and transfer status tracking.
          </Text>
        </div>
      </div>

      {canCreate && (
        <CreateReferralPanel
          onCreated={() => void queryClient.invalidateQueries({ queryKey: ['referrals'] })}
        />
      )}

      <section aria-label="Referrals queue" className="card">
        <div className="page-header" style={{ margin: 0 }}>
          <h2>Referrals Queue</h2>
          <div className="page-header-meta">
            <select
              aria-label="Filter by direction"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'all' | ReferralDirection)}
            >
              <option value="all">All directions</option>
              <option value="out">Outbound</option>
              <option value="in">Inbound</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReferralStatus)}
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p>No referrals found matching the selected filters.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filtered.map((ref) => (
              <li
                key={ref.id}
                className={ref.id === selectedId ? 'selected' : undefined}
                style={{
                  padding: '10px 14px',
                  background: ref.id === selectedId ? 'var(--color-primary-light)' : 'white',
                  border: `1px solid ${ref.id === selectedId ? 'var(--color-primary)' : '#e2e8f0'}`,
                  borderRadius: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  className="list-row-button"
                  onClick={() => setSelectedId(ref.id)}
                  style={{ flex: 1, cursor: 'pointer' }}
                >
                  <span className={`pill ${ref.direction === 'out' ? 'pill--info' : 'pill--success'}`}>
                    {ref.direction === 'out' ? 'Outbound' : 'Inbound'}
                  </span>{' '}
                  <strong>{ref.referral_id}</strong> — {ref.facility} — {ref.patient_mrn} {ref.patient_name}
                </button>
                <StatusBadge status={ref.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <ReferralDetail
          referral={selected}
          canUpdate={canUpdate}
          actionError={actionError}
          isUpdating={statusMutation.isPending}
          onMarkCompleted={() => statusMutation.mutate({ id: selected.id, status: 'completed' })}
          onCancel={() => statusMutation.mutate({ id: selected.id, status: 'cancelled' })}
        />
      )}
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
  return (
    <section aria-label="Selected referral" className="card">
      <h2>
        {referral.referral_id} — {referral.direction === 'out' ? 'Outbound' : 'Inbound'}
      </h2>
      <p>
        Patient: <strong>{referral.patient_mrn}</strong> — {referral.patient_name}
      </p>
      <p>Facility: {referral.facility}</p>
      {referral.reason && <p>Reason: {referral.reason}</p>}
      <p>
        Status: <StatusBadge status={referral.status} />
      </p>

      {actionError && <p role="alert">{actionError}</p>}

      {canUpdate && referral.status === 'open' && (
        <div className="actions">
          <Button
            type="primary"
            aria-label="Mark Completed"
            disabled={isUpdating}
            loading={isUpdating}
            onClick={onMarkCompleted}
          >
            Mark Completed
          </Button>
          <Button
            danger
            aria-label="Cancel Referral"
            disabled={isUpdating}
            onClick={onCancel}
          >
            Cancel Referral
          </Button>
        </div>
      )}
    </section>
  );
}
