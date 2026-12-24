import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useMemo, type FormEvent } from 'react';
import {
  Button,
  Input,
  Typography,
  Card,
  Row,
  Col,
  Tag,
  Badge,
  Empty,
  Space,
  Radio,
  Alert,
  Tabs,
  Modal,
  Select,
  InputNumber,
  Tooltip,
  Divider,
  message,
} from 'antd';
import {
  SearchOutlined,
  MedicineBoxOutlined,
  HeartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserAddOutlined,
  ArrowRightOutlined,
  ThunderboltOutlined,
  LockOutlined,
  UnlockOutlined,
  SafetyCertificateOutlined,
  FileTextOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  DollarOutlined,
  ExperimentOutlined,
} from '@ant-design/icons';
import {
  ICD10_CODES,
  calculateNews2,
  evaluateBmiForAge,
  checkPrescriptionSafety,
  type Vitals,
  type OpdStatus,
  type ClosureGateStatus,
  type EncounterAddendum,
} from '@hms/shared';
import { checkIn, findPatients } from '../lib/offlineRegistration';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import {
  getQueue,
  checkDuplicateEncounter,
  getClosureGates,
  claimOpdVisit,
  unclaimOpdVisit,
  startTriage,
  completeTriage,
  startConsultation,
  completeConsultation,
  closeEncounter,
  exitEncounter,
  addConsultationAddendum,
  type OpdVisit,
} from '../api/opdVisits';
import { searchPatients, type Patient } from '../api/patients';
import { ApiError } from '../lib/api';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

const EMPTY_VITALS: Record<keyof Vitals, string> = {
  temperatureC: '',
  pulseBpm: '',
  respiratoryRate: '',
  bloodPressureSystolic: '',
  bloodPressureDiastolic: '',
  spo2: '',
  weightKg: '',
  heightCm: '',
};

function toVitalsPayload(form: Record<keyof Vitals, string>): Vitals {
  const payload: Vitals = {};
  for (const [key, value] of Object.entries(form) as [keyof Vitals, string][]) {
    if (value !== '') payload[key] = Number(value);
  }
  return payload;
}

export function OpdPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [activeQueueTab, setActiveQueueTab] = useState<'triage' | 'doctor' | 'fulfillment' | 'archive'>('doctor');
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);

  // Modals
  const [checkInModalOpen, setCheckInModalOpen] = useState(false);
  const [closeEncounterModalOpen, setCloseEncounterModalOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [addendumModalOpen, setAddendumModalOpen] = useState(false);

  // Queries
  const queueQuery = useQuery({
    queryKey: ['opd-visits', 'queue', activeQueueTab],
    queryFn: () => getQueue(session!.token, undefined, activeQueueTab),
    enabled: Boolean(session),
    refetchInterval: 10_000,
  });

  const visits = queueQuery.data ?? [];
  const selectedVisit = visits.find((v) => v.id === selectedVisitId) ?? null;

  function invalidateQueue() {
    void queryClient.invalidateQueries({ queryKey: ['opd-visits'] });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '2rem' }}>
      {/* Page Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={2} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MedicineBoxOutlined style={{ color: 'var(--color-primary, #0284c7)' }} /> Outpatient Department (OPD)
          </Title>
          <Text type="secondary">
            Role-gated patient encounters, NEWS2 triage, priority token queues, prescribing safety, and closure verification.
          </Text>
        </div>
        <div>
          {permissions.includes('opd:visit:create') && (
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              onClick={() => setCheckInModalOpen(true)}
              size="large"
            >
              + Check In Patient
            </Button>
          )}
        </div>
      </div>

      {/* Main Queue Tabs */}
      <Tabs
        activeKey={activeQueueTab}
        onChange={(k) => {
          setActiveQueueTab(k as any);
          setSelectedVisitId(null);
        }}
        type="card"
        items={[
          {
            key: 'doctor',
            label: (
              <span>
                <MedicineBoxOutlined /> Doctor Queue ({visits.filter((v) => ['waiting_doctor', 'in_consultation'].includes(v.status)).length || (activeQueueTab === 'doctor' ? visits.length : '')})
              </span>
            ),
          },
          {
            key: 'triage',
            label: (
              <span>
                <HeartOutlined /> Triage & Vitals ({visits.filter((v) => ['waiting', 'in_triage'].includes(v.status)).length || (activeQueueTab === 'triage' ? visits.length : '')})
              </span>
            ),
          },
          {
            key: 'fulfillment',
            label: (
              <span>
                <ExperimentOutlined /> Lab & Pharmacy Fulfillment ({visits.filter((v) => v.status === 'consultation_done').length || (activeQueueTab === 'fulfillment' ? visits.length : '')})
              </span>
            ),
          },
          {
            key: 'archive',
            label: (
              <span>
                <FileTextOutlined /> Completed & Closed
              </span>
            ),
          },
        ]}
      />

      {/* Main Grid: Left Queue List, Right Workbench */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 420px', gap: '1.25rem' }}>
        {/* Left: Queue Cards List */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Title level={4} style={{ margin: 0 }}>Active Encounters</Title>
            <Text type="secondary">{visits.length} patient(s) in this stage</Text>
          </div>

          {visits.length === 0 ? (
            <div style={{ padding: '40px 0', textAlign: 'center' }}>
              <Empty description="No patients currently in this queue." />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {visits.map((visit) => {
                const isSelected = visit.id === selectedVisitId;
                const isStat = visit.queue_priority === 'stat';
                const isUrgent = visit.queue_priority === 'urgent';

                return (
                  <div
                    key={visit.id}
                    onClick={() => setSelectedVisitId(visit.id)}
                    style={{
                      padding: '12px 16px',
                      background: isSelected ? '#f0f9ff' : '#ffffff',
                      border: `1px solid ${isSelected ? '#0284c7' : isStat ? '#ef4444' : '#e2e8f0'}`,
                      borderRadius: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      boxShadow: isStat ? '0 0 0 1px #ef4444' : undefined,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {visit.token_number && (
                          <Tag color="geekblue" style={{ fontWeight: 700 }}>
                            {visit.token_number}
                          </Tag>
                        )}
                        <Text strong style={{ fontSize: '1rem' }}>
                          {visit.full_name}
                        </Text>
                        <Text type="secondary" style={{ fontSize: '0.85rem' }}>
                          ({visit.mrn})
                        </Text>
                        {isStat && (
                          <Tag color="error" icon={<ThunderboltOutlined />}>
                            STAT EMERGENCY
                          </Tag>
                        )}
                        {isUrgent && (
                          <Tag color="warning">URGENT</Tag>
                        )}
                        {visit.claimed_by && (
                          <Tag color="purple" icon={<LockOutlined />}>
                            In Care
                          </Tag>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: 12, fontSize: '0.82rem', color: '#64748b' }}>
                        <span>Payer: <strong>{visit.payer_category?.toUpperCase()}</strong></span>
                        {visit.news2_score !== undefined && visit.news2_score !== null && (
                          <span>NEWS2: <strong>{visit.news2_score} ({visit.news2_risk || 'Low'})</strong></span>
                        )}
                        <span>Arrived: {new Date(visit.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>

                    <StatusBadge status={visit.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Encounter Action Workbench */}
        <div>
          {selectedVisit ? (
            <OpdEncounterWorkbench
              visit={selectedVisit}
              onUpdated={invalidateQueue}
              onOpenCloseModal={() => setCloseEncounterModalOpen(true)}
              onOpenExitModal={() => setExitModalOpen(true)}
              onOpenAddendumModal={() => setAddendumModalOpen(true)}
            />
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '50px 20px' }}>
              <MedicineBoxOutlined style={{ fontSize: 40, color: '#94a3b8', marginBottom: 12 }} />
              <Title level={4} style={{ margin: 0 }}>Select an Encounter</Title>
              <Text type="secondary">Click any patient from the queue to start triage, consult, view gates, or add addenda.</Text>
            </div>
          )}
        </div>
      </div>

      {/* Check-In Modal with Duplicate Warning */}
      <CheckInModal
        open={checkInModalOpen}
        onClose={() => setCheckInModalOpen(false)}
        onCreated={invalidateQueue}
      />

      {/* Closure Gates Modal */}
      {selectedVisit && (
        <ClosureGatesModal
          open={closeEncounterModalOpen}
          onClose={() => setCloseEncounterModalOpen(false)}
          visit={selectedVisit}
          onClosed={invalidateQueue}
        />
      )}

      {/* Exit Encounter Modal */}
      {selectedVisit && (
        <ExitEncounterModal
          open={exitModalOpen}
          onClose={() => setExitModalOpen(false)}
          visit={selectedVisit}
          onExited={invalidateQueue}
        />
      )}

      {/* Addendum Modal */}
      {selectedVisit && (
        <AddendumModal
          open={addendumModalOpen}
          onClose={() => setAddendumModalOpen(false)}
          visit={selectedVisit}
          onSaved={invalidateQueue}
        />
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Encounter Action Workbench
// -------------------------------------------------------------

function OpdEncounterWorkbench({
  visit,
  onUpdated,
  onOpenCloseModal,
  onOpenExitModal,
  onOpenAddendumModal,
}: {
  visit: OpdVisit;
  onUpdated: () => void;
  onOpenCloseModal: () => void;
  onOpenExitModal: () => void;
  onOpenAddendumModal: () => void;
}) {
  const { session, permissions } = useAuth();
  const [notes, setNotes] = useState(visit.notes || '');
  const [diagnosisCode, setDiagnosisCode] = useState(visit.diagnosis_code || '');
  const [vitalsForm, setVitalsForm] = useState<Record<keyof Vitals, string>>({
    temperatureC: visit.vitals?.temperatureC?.toString() || '',
    pulseBpm: visit.vitals?.pulseBpm?.toString() || '',
    respiratoryRate: visit.vitals?.respiratoryRate?.toString() || '',
    bloodPressureSystolic: visit.vitals?.bloodPressureSystolic?.toString() || '',
    bloodPressureDiastolic: visit.vitals?.bloodPressureDiastolic?.toString() || '',
    spo2: visit.vitals?.spo2?.toString() || '',
    weightKg: visit.vitals?.weightKg?.toString() || '',
    heightCm: visit.vitals?.heightCm?.toString() || '',
  });
  const [error, setError] = useState<string | null>(null);

  const isClaimedByMe = visit.claimed_by === session?.staffId;
  const isClaimedByOther = visit.claimed_by && !isClaimedByMe;

  // Real-time NEWS2 calculation
  const liveNews2 = useMemo(() => {
    return calculateNews2({
      respirationRate: parseFloat(vitalsForm.respiratoryRate) || undefined,
      spo2: parseFloat(vitalsForm.spo2) || undefined,
      systolicBp: parseFloat(vitalsForm.bloodPressureSystolic) || undefined,
      pulseBpm: parseFloat(vitalsForm.pulseBpm) || undefined,
      temperatureC: parseFloat(vitalsForm.temperatureC) || undefined,
    });
  }, [vitalsForm]);

  // Pediatric-aware BMI
  const ageYears = visit.date_of_birth
    ? Math.floor((Date.now() - new Date(visit.date_of_birth).getTime()) / (365.25 * 24 * 3600 * 1000))
    : 30;

  const bmiEval = useMemo(() => {
    return evaluateBmiForAge(
      parseFloat(vitalsForm.weightKg) || 0,
      parseFloat(vitalsForm.heightCm) || 0,
      ageYears,
    );
  }, [vitalsForm.weightKg, vitalsForm.heightCm, ageYears]);

  // Mutations
  const claimMutation = useMutation({
    mutationFn: () => claimOpdVisit(session!.token, visit.id),
    onSuccess: onUpdated,
  });

  const unclaimMutation = useMutation({
    mutationFn: () => unclaimOpdVisit(session!.token, visit.id),
    onSuccess: onUpdated,
  });

  const startTriageMutation = useMutation({
    mutationFn: () => startTriage(session!.token, visit.id),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to start triage'),
  });

  const completeTriageMutation = useMutation({
    mutationFn: () =>
      completeTriage(session!.token, visit.id, {
        vitals: toVitalsPayload(vitalsForm),
        news2_score: liveNews2.score,
        news2_risk: liveNews2.riskLevel,
        queue_priority: liveNews2.suggestedPriority,
      }),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to save triage'),
  });

  const startConsultMutation = useMutation({
    mutationFn: () => startConsultation(session!.token, visit.id),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to start consultation'),
  });

  const completeConsultMutation = useMutation({
    mutationFn: () => completeConsultation(session!.token, visit.id, { notes, diagnosis_code: diagnosisCode }),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to complete consultation'),
  });

  const addendaList: EncounterAddendum[] = visit.consultation_addenda
    ? (typeof visit.consultation_addenda === 'string' ? JSON.parse(visit.consultation_addenda) : visit.consultation_addenda)
    : [];

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header Info */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {visit.token_number && <Tag color="geekblue">{visit.token_number}</Tag>}
            <Title level={4} style={{ margin: 0 }}>{visit.full_name}</Title>
          </div>
          <Text type="secondary" style={{ fontSize: '0.85rem' }}>
            MRN: {visit.mrn} • {visit.gender || 'Unknown'} • Age: {ageYears}y
          </Text>
        </div>
        <StatusBadge status={visit.status} />
      </div>

      {/* Allergies Warning */}
      {visit.allergies && (
        <Alert
          message={`Known Allergies: ${visit.allergies}`}
          type="error"
          showIcon
          style={{ fontSize: '0.85rem', padding: '6px 12px' }}
        />
      )}

      {/* Claim Lock Status Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
        {visit.claimed_by ? (
          <Tag color="purple" icon={<LockOutlined />}>
            Locked to {isClaimedByMe ? 'You' : visit.claimed_by}
          </Tag>
        ) : (
          <Tag color="default">Unclaimed</Tag>
        )}

        {isClaimedByMe ? (
          <Button size="small" onClick={() => unclaimMutation.mutate()} loading={unclaimMutation.isPending}>
            Release Lock
          </Button>
        ) : (
          <Button
            size="small"
            type="dashed"
            icon={<LockOutlined />}
            onClick={() => claimMutation.mutate()}
            loading={claimMutation.isPending}
            disabled={Boolean(isClaimedByOther)}
          >
            Claim Encounter
          </Button>
        )}
      </div>

      <Divider style={{ margin: '2px 0' }} />

      {/* Stage 1: Triage & Vitals (Nurse) */}
      {(visit.status === 'waiting' || visit.status === 'in_triage') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong>Triage & Physiological Vitals</Text>
            {liveNews2.score > 0 && (
              <Tag color={liveNews2.score >= 7 ? 'error' : liveNews2.score >= 5 ? 'warning' : 'blue'}>
                NEWS2: {liveNews2.score} ({liveNews2.riskLevel.toUpperCase()})
              </Tag>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Temp (°C)</label>
              <Input
                size="small"
                value={vitalsForm.temperatureC}
                onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: e.target.value })}
                placeholder="36.8"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Pulse (bpm)</label>
              <Input
                size="small"
                value={vitalsForm.pulseBpm}
                onChange={(e) => setVitalsForm({ ...vitalsForm, pulseBpm: e.target.value })}
                placeholder="72"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Resp Rate</label>
              <Input
                size="small"
                value={vitalsForm.respiratoryRate}
                onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: e.target.value })}
                placeholder="16"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>SpO2 (%)</label>
              <Input
                size="small"
                value={vitalsForm.spo2}
                onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: e.target.value })}
                placeholder="98"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>BP Systolic</label>
              <Input
                size="small"
                value={vitalsForm.bloodPressureSystolic}
                onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSystolic: e.target.value })}
                placeholder="120"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>BP Diastolic</label>
              <Input
                size="small"
                value={vitalsForm.bloodPressureDiastolic}
                onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDiastolic: e.target.value })}
                placeholder="80"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Weight (kg)</label>
              <Input
                size="small"
                value={vitalsForm.weightKg}
                onChange={(e) => setVitalsForm({ ...vitalsForm, weightKg: e.target.value })}
                placeholder="70"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Height (cm)</label>
              <Input
                size="small"
                value={vitalsForm.heightCm}
                onChange={(e) => setVitalsForm({ ...vitalsForm, heightCm: e.target.value })}
                placeholder="175"
              />
            </div>
          </div>

          {bmiEval && (
            <div style={{ fontSize: '0.8rem', background: '#f1f5f9', padding: '4px 8px', borderRadius: 4 }}>
              <strong>BMI: {bmiEval.bmi}</strong> — <Tag color={bmiEval.color}>{bmiEval.category}</Tag>
            </div>
          )}

          {error && <Alert message={error} type="error" showIcon />}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            {visit.status === 'waiting' && (
              <Button
                type="primary"
                onClick={() => startTriageMutation.mutate()}
                loading={startTriageMutation.isPending}
              >
                Start Triage
              </Button>
            )}
            {visit.status === 'in_triage' && (
              <Button
                type="primary"
                onClick={() => completeTriageMutation.mutate()}
                loading={completeTriageMutation.isPending}
              >
                Complete Triage & Send to Doctor
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Stage 2: Doctor Consultation */}
      {(visit.status === 'waiting_doctor' || visit.status === 'in_consultation' || visit.status === 'consultation_done') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Text strong>Doctor Clinical Consultation</Text>

          {visit.vitals && (
            <div style={{ fontSize: '0.8rem', background: '#f8fafc', padding: 8, borderRadius: 6 }}>
              <div><strong>Vitals:</strong> BP {visit.vitals.bloodPressureSystolic}/{visit.vitals.bloodPressureDiastolic} mmHg • Pulse {visit.vitals.pulseBpm} bpm • SpO2 {visit.vitals.spo2}% • Temp {visit.vitals.temperatureC}°C</div>
            </div>
          )}

          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 2 }}>ICD-10 Diagnosis</label>
            <Select
              showSearch
              value={diagnosisCode || undefined}
              onChange={setDiagnosisCode}
              placeholder="Search diagnosis..."
              style={{ width: '100%' }}
              size="small"
              disabled={visit.status === 'consultation_done'}
            >
              {ICD10_CODES.map((c) => (
                <Option key={c.code} value={c.code}>
                  {c.code} — {c.description}
                </Option>
              ))}
            </Select>
          </div>

          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 2 }}>Clinical Consultation Notes</label>
            <Input.TextArea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="History, examination findings, and management plan..."
              disabled={visit.status === 'consultation_done'}
            />
          </div>

          {error && <Alert message={error} type="error" showIcon />}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {visit.status === 'waiting_doctor' && (
              <Button type="primary" onClick={() => startConsultMutation.mutate()} loading={startConsultMutation.isPending}>
                Start Consultation
              </Button>
            )}
            {visit.status === 'in_consultation' && (
              <Button type="primary" onClick={() => completeConsultMutation.mutate()} loading={completeConsultMutation.isPending}>
                Save Consultation & Place Orders
              </Button>
            )}
            {visit.status === 'consultation_done' && (
              <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={onOpenCloseModal}>
                Inspect Gates & Close Visit
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Addenda Section */}
      {addendaList.length > 0 && (
        <div>
          <Divider style={{ margin: '8px 0' }} />
          <Text strong style={{ fontSize: '0.85rem' }}>Signed Addenda ({addendaList.length})</Text>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
            {addendaList.map((a) => (
              <div key={a.id} style={{ fontSize: '0.8rem', background: '#f8fafc', border: '1px solid #e2e8f0', padding: 6, borderRadius: 4 }}>
                <div><strong>{a.author_name} ({a.author_role}):</strong> {a.note}</div>
                <div style={{ color: '#94a3b8', fontSize: '0.72rem' }}>{new Date(a.timestamp).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completed State Actions */}
      {visit.status === 'completed' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#ecfdf5', border: '1px solid #10b981', padding: 10, borderRadius: 6 }}>
          <div style={{ color: '#047857', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircleOutlined /> Encounter Completed & Closed
          </div>
          {visit.closure_notes && <div style={{ fontSize: '0.82rem' }}>Closure: {visit.closure_notes}</div>}
          <Button size="small" type="dashed" onClick={onOpenAddendumModal}>
            + Add Signed Addendum
          </Button>
        </div>
      )}

      {/* Exit Actions for active visits */}
      {['waiting', 'in_triage', 'waiting_doctor'].includes(visit.status) && (
        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 6 }}>
          <Button size="small" danger type="link" onClick={onOpenExitModal}>
            Exit (No-show / Left without seen)
          </Button>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Modals
// -------------------------------------------------------------

function CheckInModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { session } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [payerCategory, setPayerCategory] = useState('cash');
  const [policyNumber, setPolicyNumber] = useState('');
  const [priority, setPriority] = useState<'routine' | 'urgent' | 'stat'>('routine');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patientsQuery = useQuery({
    queryKey: ['patients', 'search', searchTerm],
    networkMode: 'always',
    queryFn: () => findPatients(() => searchPatients(session!.token, { name: searchTerm }), searchTerm),
    enabled: Boolean(searchTerm.trim().length >= 2),
  });

  const duplicateCheckMutation = useMutation({
    mutationFn: (patientId: string) => checkDuplicateEncounter(session!.token, patientId),
    onSuccess: (res) => {
      if (res.hasOpenEncounter) {
        setDuplicateWarning(`Warning: Patient already has an active visit today (${res.encounter?.token_number || res.encounter?.visit_id} - ${res.encounter?.status}).`);
      } else {
        setDuplicateWarning(null);
      }
    },
  });

  const checkInMutation = useMutation({
    networkMode: 'always',
    mutationFn: () =>
      checkIn(session!, {
        patient_id: selectedPatient!.id,
        payer_category: payerCategory,
        insurance_policy_number: policyNumber || undefined,
        queue_priority: priority,
      }),
    onSuccess: (result) => {
      if (result === 'queued') {
        void message.success('Saved on this device. The token number is assigned after sync.');
      }
      onClose();
      setSelectedPatient(null);
      setSearchTerm('');
      onCreated();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Check-in failed'),
  });

  function handleSelectPatient(p: Patient) {
    setSelectedPatient(p);
    setPayerCategory(p.payer_category || 'cash');
    duplicateCheckMutation.mutate(p.id);
  }

  return (
    <Modal
      title="Check In Outpatient"
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (!selectedPatient) {
          setError('Please select a patient');
          return;
        }
        checkInMutation.mutate();
      }}
      confirmLoading={checkInMutation.isPending}
      okText="Generate Token & Check In"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        {!selectedPatient ? (
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Find Patient</label>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Search by MRN, name, or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            {patientsQuery.data && patientsQuery.data.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8, maxHeight: 180, overflowY: 'auto' }}>
                {patientsQuery.data.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPatient(p)}
                    style={{
                      padding: '8px 10px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span><strong>{p.full_name}</strong> ({p.mrn})</span>
                    <span style={{ color: '#64748b', fontSize: '0.82rem' }}>{p.phone}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ background: '#f0f9ff', padding: 10, borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Text strong>{selectedPatient.full_name}</Text>
              <div style={{ fontSize: '0.82rem', color: '#64748b' }}>MRN: {selectedPatient.mrn}</div>
            </div>
            <Button size="small" onClick={() => setSelectedPatient(null)}>Change</Button>
          </div>
        )}

        {duplicateWarning && (
          <Alert message={duplicateWarning} type="warning" showIcon />
        )}

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Payer Category</label>
          <Select value={payerCategory} onChange={setPayerCategory} style={{ width: '100%' }}>
            <Option value="cash">Cash (Pay at time of service)</Option>
            <Option value="insurance">Health Insurance (Direct Bill)</Option>
            <Option value="corporate">Corporate Credit</Option>
            <Option value="free_care">Free Care / Exemption</Option>
          </Select>
        </div>

        {payerCategory === 'insurance' && (
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Insurance Member / Policy #</label>
            <Input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="e.g. POL-882109" />
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Initial Priority</label>
          <Select value={priority} onChange={setPriority} style={{ width: '100%' }}>
            <Option value="routine">Routine</Option>
            <Option value="urgent">Urgent</Option>
            <Option value="stat">STAT / Emergency</Option>
          </Select>
        </div>

        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}

function ClosureGatesModal({
  open,
  onClose,
  visit,
  onClosed,
}: {
  open: boolean;
  onClose: () => void;
  visit: OpdVisit;
  onClosed: () => void;
}) {
  const { session } = useAuth();
  const [closureNotes, setClosureNotes] = useState('Routine consultation completed, patient discharged.');

  const gatesQuery = useQuery({
    queryKey: ['closure-gates', visit.id],
    queryFn: () => getClosureGates(session!.token, visit.id),
    enabled: open,
  });

  const closeMutation = useMutation({
    mutationFn: () => closeEncounter(session!.token, visit.id, closureNotes),
    onSuccess: () => {
      onClose();
      onClosed();
    },
  });

  const gates = gatesQuery.data;

  return (
    <Modal
      title={`Encounter Closure Gates Inspection — ${visit.token_number || visit.visit_id}`}
      open={open}
      onCancel={onClose}
      onOk={() => closeMutation.mutate()}
      confirmLoading={closeMutation.isPending}
      okButtonProps={{ disabled: !gates?.canClose }}
      okText="Confirm & Close Visit"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <Paragraph type="secondary">
          The system blocks visit closure until all safety gates (lab results reviewed, prescriptions fulfilled, bill settled) are cleared.
        </Paragraph>

        {gatesQuery.isLoading ? (
          <Text>Checking closure gates...</Text>
        ) : gates ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 4 }}>
              <span>Diagnostic Lab Results Reviewed:</span>
              {gates.pendingLabOrders === 0 ? <Tag color="success">All Cleared</Tag> : <Tag color="error">{gates.pendingLabOrders} Pending</Tag>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 4 }}>
              <span>Critical Lab Values Acknowledged:</span>
              {gates.unacknowledgedCriticals === 0 ? <Tag color="success">Cleared</Tag> : <Tag color="error">{gates.unacknowledgedCriticals} Unreviewed</Tag>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 4 }}>
              <span>Prescription Dispensing:</span>
              {gates.undispensedPrescriptions === 0 ? <Tag color="success">Fulfilled</Tag> : <Tag color="warning">{gates.undispensedPrescriptions} Pending</Tag>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 4 }}>
              <span>Billing & Settlement:</span>
              {gates.isBillSettled ? <Tag color="success">Settled / Insurance</Tag> : <Tag color="error">Unpaid</Tag>}
            </div>

            {!gates.canClose && (
              <Alert
                message="Closure Blocked"
                description={gates.blockers.join(' • ')}
                type="error"
                showIcon
              />
            )}
          </div>
        ) : null}

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Closure / Discharge Notes</label>
          <Input.TextArea rows={2} value={closureNotes} onChange={(e) => setClosureNotes(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function ExitEncounterModal({
  open,
  onClose,
  visit,
  onExited,
}: {
  open: boolean;
  onClose: () => void;
  visit: OpdVisit;
  onExited: () => void;
}) {
  const { session } = useAuth();
  const [exitStatus, setExitStatus] = useState<'cancelled' | 'no_show' | 'left_without_being_seen'>('left_without_being_seen');
  const [reason, setReason] = useState('Patient departed queue before triage');

  const mutation = useMutation({
    mutationFn: () => exitEncounter(session!.token, visit.id, exitStatus, reason),
    onSuccess: () => {
      onClose();
      onExited();
    },
  });

  return (
    <Modal
      title="Exit Encounter"
      open={open}
      onCancel={onClose}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okText="Record Exit"
      okButtonProps={{ danger: true }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Exit State</label>
          <Select value={exitStatus} onChange={setExitStatus} style={{ width: '100%' }}>
            <Option value="left_without_being_seen">Left Without Being Seen (LWBS)</Option>
            <Option value="no_show">No Show (Did not arrive for appointment)</Option>
            <Option value="cancelled">Cancelled Encounter</Option>
          </Select>
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Reason / Notes</label>
          <Input.TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function AddendumModal({
  open,
  onClose,
  visit,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  visit: OpdVisit;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [note, setNote] = useState('');

  const mutation = useMutation({
    mutationFn: () => addConsultationAddendum(session!.token, visit.id, note),
    onSuccess: () => {
      onClose();
      setNote('');
      onSaved();
    },
  });

  return (
    <Modal
      title={`Add Signed Addendum — ${visit.token_number || visit.visit_id}`}
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (note.trim()) mutation.mutate();
      }}
      confirmLoading={mutation.isPending}
      okText="Sign & Save Addendum"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <Paragraph type="secondary">
          Closed encounters cannot be edited. Addenda append a permanent, signed amendment with author and timestamp.
        </Paragraph>
        <Input.TextArea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Follow-up phone call: Patient reports symptom resolution on prescribed course."
        />
      </div>
    </Modal>
  );
}
