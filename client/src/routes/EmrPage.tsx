import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Input,
  Typography,
  Card,
  Tabs,
  Button,
  Tag,
  Modal,
  Select,
  Alert,
  Descriptions,
  Space,
  Badge,
  Table,
  message,
  Divider,
} from 'antd';
import {
  SearchOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  FileTextOutlined,
  ExperimentOutlined,
  MedicineBoxOutlined,
  HistoryOutlined,
  HeartOutlined,
  UserSwitchOutlined,
  LockOutlined,
  PrinterOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import { searchPatients, type Patient } from '../api/patients';
import {
  getPatientEmr,
  addCuratedProblem,
  updateCuratedProblemStatus,
  createClinicalNote,
  signClinicalNote,
  addNoteAddendum,
  addImmunization,
  addPastHistory,
  addCareAlert,
  breakGlassAccess,
  validateMergeSafeguards,
  mergePatients,
  unmergePatients,
  type PatientEmrRecord,
  type CuratedProblem,
  type ClinicalNote,
  type MedicationProfileItem,
  type LabDiagnosticEntry,
  type LongitudinalVitalsPoint,
  type ImmunizationRecord,
  type PastHistoryItem,
  type CareAlert,
  type MergeSafeguardResult,
} from '../api/emr';
import { StatusBadge } from '../components/StatusBadge';
import { reviewResult } from '../api/labOrders';
import { ApiError } from '../lib/api';
import { ICD10_CODES } from '@hms/shared';

const { Text, Title, Paragraph } = Typography;

const ENCOUNTER_LABELS: Record<string, string> = {
  opd_visit: 'OPD Visit',
  admission: 'Inpatient Stay',
  referral: 'Referral',
};

const ENCOUNTER_TONES: Record<string, string> = {
  opd_visit: 'blue',
  admission: 'orange',
  referral: 'green',
};

export function EmrPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();

  const reviewLabMutation = useMutation({
    mutationFn: (orderId: string) => reviewResult(session!.token, orderId),
    onSuccess: () => {
      message.success('Lab result marked as reviewed');
      void queryClient.invalidateQueries({ queryKey: ['emr', selectedPatientId] });
      void queryClient.invalidateQueries({ queryKey: ['opd-visits'] });
    },
    onError: (err) => message.error(err instanceof ApiError ? err.message : 'Failed to review lab result'),
  });

  if (!permissions.includes('patient:read') && !permissions.includes('emr:read')) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <Alert
          type="error"
          message="Access Restricted"
          description="You do not have permission to view patient medical records."
          showIcon
        />
      </div>
    );
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  // Modals state
  const [isProblemModalOpen, setIsProblemModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isAddendumModalOpen, setIsAddendumModalOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isBreakGlassOpen, setIsBreakGlassOpen] = useState(false);
  const [isImmunizationOpen, setIsImmunizationOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);

  // Form states
  const [problemForm, setProblemForm] = useState({ diagnosis_code: '', status: 'active', onset_date: '', notes: '' });
  const [noteForm, setNoteForm] = useState({
    title: '',
    note_type: 'soap_progress',
    encounter_type: 'general',
    content: '',
    is_sensitive: false,
    sensitive_category: 'general',
    is_draft: false,
  });
  const [addendumText, setAddendumText] = useState('');
  const [breakGlassReason, setBreakGlassReason] = useState('');
  const [immunizationForm, setImmunizationForm] = useState({ vaccine_name: '', dose_number: 1, batch_number: '', notes: '' });
  const [historyForm, setHistoryForm] = useState({ category: 'medical', condition_or_procedure: '', onset_year: '', notes: '' });
  const [alertForm, setAlertForm] = useState({ category: 'isolation', severity: 'high', title: '', details: '' });

  // Merge state
  const [mergeCandidateId, setMergeCandidateId] = useState('');
  const [mergeReason, setMergeReason] = useState('');
  const [safeguardResult, setSafeguardResult] = useState<MergeSafeguardResult | null>(null);

  // Search Patients
  const patientsQuery = useQuery({
    queryKey: ['patients', 'search', searchQuery],
    queryFn: () => searchPatients(session!.token, { name: searchQuery, mrn: searchQuery }),
    enabled: Boolean(session && searchQuery.trim().length >= 2),
  });

  // Patient EMR
  const emrQuery = useQuery({
    queryKey: ['patient', selectedPatientId, 'emr'],
    queryFn: () => getPatientEmr(session!.token, selectedPatientId!),
    enabled: Boolean(session && selectedPatientId),
  });

  // Mutations
  const problemMutation = useMutation({
    mutationFn: (data: typeof problemForm) => {
      const icd = ICD10_CODES.find((c) => c.code.toLowerCase() === data.diagnosis_code.toLowerCase());
      return addCuratedProblem(session!.token, selectedPatientId!, {
        ...data,
        diagnosis_title: icd ? icd.description : data.diagnosis_code,
      });
    },
    onSuccess: () => {
      message.success('Problem added to curated list');
      setIsProblemModalOpen(false);
      setProblemForm({ diagnosis_code: '', status: 'active', onset_date: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const updateProblemStatusMutation = useMutation({
    mutationFn: ({ problemId, status }: { problemId: string; status: string }) =>
      updateCuratedProblemStatus(session!.token, problemId, status),
    onSuccess: () => {
      message.success('Problem status updated');
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const noteMutation = useMutation({
    mutationFn: (data: typeof noteForm) => createClinicalNote(session!.token, selectedPatientId!, data),
    onSuccess: () => {
      message.success('Clinical note recorded');
      setIsNoteModalOpen(false);
      setNoteForm({
        title: '',
        note_type: 'soap_progress',
        encounter_type: 'general',
        content: '',
        is_sensitive: false,
        sensitive_category: 'general',
        is_draft: false,
      });
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const signNoteMutation = useMutation({
    mutationFn: (noteId: string) => signClinicalNote(session!.token, noteId),
    onSuccess: () => {
      message.success('Clinical note signed & sealed');
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const addendumMutation = useMutation({
    mutationFn: () => addNoteAddendum(session!.token, selectedNoteId!, addendumText),
    onSuccess: () => {
      message.success('Addendum appended to note');
      setIsAddendumModalOpen(false);
      setAddendumText('');
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const breakGlassMutation = useMutation({
    mutationFn: () => breakGlassAccess(session!.token, selectedPatientId!, breakGlassReason),
    onSuccess: () => {
      message.success('Break-glass emergency access authorized');
      setIsBreakGlassOpen(false);
      setBreakGlassReason('');
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const immunizationMutation = useMutation({
    mutationFn: (data: typeof immunizationForm) => addImmunization(session!.token, selectedPatientId!, data),
    onSuccess: () => {
      message.success('Immunization recorded');
      setIsImmunizationOpen(false);
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const historyMutation = useMutation({
    mutationFn: (data: typeof historyForm) => addPastHistory(session!.token, selectedPatientId!, data),
    onSuccess: () => {
      message.success('Past clinical history item saved');
      setIsHistoryOpen(false);
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const alertMutation = useMutation({
    mutationFn: (data: typeof alertForm) => addCareAlert(session!.token, selectedPatientId!, data),
    onSuccess: () => {
      message.success('Care alert activated');
      setIsAlertOpen(false);
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const validateSafeguardsMutation = useMutation({
    mutationFn: () => validateMergeSafeguards(session!.token, selectedPatientId!, mergeCandidateId),
    onSuccess: (data) => {
      setSafeguardResult(data);
    },
    onError: (err: Error) => message.error(err.message),
  });

  const mergeMutation = useMutation({
    mutationFn: () => mergePatients(session!.token, selectedPatientId!, mergeCandidateId, mergeReason),
    onSuccess: () => {
      message.success('Charts merged successfully! Reversible log preserved.');
      setIsMergeModalOpen(false);
      setMergeCandidateId('');
      setMergeReason('');
      setSafeguardResult(null);
      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'emr'] });
    },
    onError: (err: Error) => message.error(err.message),
  });

  const emr = emrQuery.data;
  const patient = emr?.patient;

  const canWriteProblems = permissions.includes('emr:problem:write');
  const canSignNotes = permissions.includes('emr:note:sign');
  const canBreakGlass = permissions.includes('emr:break_glass');
  const canMerge = permissions.includes('patient:merge');

  return (
    <div style={{ padding: '1.25rem', maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Search Section */}
      <Card size="small" style={{ borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>
              <SafetyCertificateOutlined style={{ color: '#0284c7', marginRight: 8 }} />
              Longitudinal Patient EMR & Charting
            </Title>
            <Text type="secondary" style={{ fontSize: '0.85rem' }}>
              Master Patient Index (MPI) • Curated Problem List • Notes with Signatures • Released Diagnostics • Medication Reconciliation
            </Text>
          </div>

          <div style={{ width: 340 }}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Search by Name, MRN, National ID, Fayda..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              allowClear
            />
          </div>
        </div>

        {/* Patient Search Results dropdown */}
        {searchQuery.trim().length >= 2 && patientsQuery.data && (
          <div style={{ marginTop: 12, maxHeight: 180, overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: 6, background: '#f8fafc' }}>
            {patientsQuery.data.length === 0 ? (
              <div style={{ padding: 12, textAlign: 'center', color: '#64748b' }}>No patients found</div>
            ) : (
              patientsQuery.data.map((p: Patient) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPatientId(p.id);
                    setSearchQuery('');
                  }}
                  style={{
                    padding: '8px 14px',
                    borderBottom: '1px solid #e2e8f0',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: selectedPatientId === p.id ? '#e0f2fe' : 'transparent',
                  }}
                >
                  <div>
                    <Text strong>{p.full_name}</Text>{' '}
                    {p.full_name_amharic && <span style={{ color: '#475569', fontSize: '0.85rem' }}>({p.full_name_amharic})</span>}
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      MRN: <strong>{p.mrn}</strong> | DOB: {p.date_of_birth || 'N/A'} | Phone: {p.phone || 'N/A'}
                    </div>
                  </div>
                  <Tag color={p.payer_category === 'cbe_insurance' ? 'purple' : 'blue'}>{p.payer_category || 'Cash'}</Tag>
                </div>
              ))
            )}
          </div>
        )}
      </Card>

      {/* Main EMR Content */}
      {selectedPatientId && emr && patient ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Universal Point-of-Care Patient Safety Banner */}
          <Card
            size="small"
            style={{
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
              boxShadow: '0 2px 4px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Title level={3} style={{ margin: 0, color: '#0f172a' }}>
                    {patient.full_name}
                  </Title>
                  {patient.full_name_amharic && (
                    <span style={{ fontSize: '1.1rem', color: '#475569', fontWeight: 500 }}>
                      ({patient.full_name_amharic})
                    </span>
                  )}
                  {patient.is_confidential && (
                    <Tag icon={<LockOutlined />} color="error">
                      Confidential Record
                    </Tag>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 6, fontSize: '0.85rem', color: '#334155' }}>
                  <span>
                    <strong>MRN:</strong> <Tag color="cyan">{patient.mrn}</Tag>
                  </span>
                  <span>
                    <strong>DOB / Age:</strong> {patient.date_of_birth || 'Estimated'} ({patient.sex || 'Unknown'})
                  </span>
                  <span>
                    <strong>Location:</strong> {patient.woreda || 'N/A'}, Kebele {patient.kebele || 'N/A'}
                  </span>
                  <span>
                    <strong>Phone:</strong> {patient.phone || 'N/A'} ({patient.phone_owner || 'Self'})
                  </span>
                  <span>
                    <strong>Payer:</strong> <Tag color="blue">{patient.payer_category?.toUpperCase() || 'CASH'}</Tag>
                  </span>
                </div>

                {/* Identifiers & Aliases */}
                {emr.identifiers && emr.identifiers.length > 1 && (
                  <div style={{ marginTop: 6, fontSize: '0.78rem', color: '#64748b' }}>
                    <strong>Secondary Identifiers / Retired MRNs: </strong>
                    {emr.identifiers
                      .filter((i) => !i.is_primary)
                      .map((i) => (
                        <Tag key={i.id} color="default" style={{ fontSize: '0.75rem' }}>
                          {i.identifier_type}: {i.identifier_value}
                        </Tag>
                      ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <Space wrap>
                <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
                  Print Summary
                </Button>
                {canBreakGlass && patient.is_confidential && (
                  <Button danger icon={<LockOutlined />} onClick={() => setIsBreakGlassOpen(true)}>
                    Break-Glass Override
                  </Button>
                )}
                {canWriteProblems && (
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsProblemModalOpen(true)}>
                    Add Problem
                  </Button>
                )}
                {canSignNotes && (
                  <Button style={{ background: '#0284c7', color: '#fff' }} icon={<FileTextOutlined />} onClick={() => setIsNoteModalOpen(true)}>
                    New Clinical Note
                  </Button>
                )}
                {canMerge && (
                  <Button icon={<UserSwitchOutlined />} onClick={() => setIsMergeModalOpen(true)}>
                    Merge Charts
                  </Button>
                )}
              </Space>
            </div>

            <Divider style={{ margin: '12px 0' }} />

            {/* Allergy & Clinical Safety Alerts Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Text strong style={{ fontSize: '0.85rem' }}>Allergy Status:</Text>
                {patient.allergy_status === 'no_known_allergies' ? (
                  <Tag color="success" icon={<CheckCircleOutlined />}>No Known Allergies (NKA)</Tag>
                ) : patient.allergy_status === 'listed' ? (
                  <Tag color="error" icon={<WarningOutlined />}>
                    LISTED ALLERGIES
                  </Tag>
                ) : (
                  <Tag color="warning" icon={<WarningOutlined />}>Allergies Not Yet Asked / Unverified</Tag>
                )}
              </div>

              {/* Active Care Alerts */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text strong style={{ fontSize: '0.85rem' }}>Care Alerts:</Text>
                {emr.care_alerts && emr.care_alerts.length > 0 ? (
                  emr.care_alerts.map((a: CareAlert) => (
                    <Tag key={a.id} color={a.severity === 'critical' ? 'magenta' : a.severity === 'high' ? 'red' : 'gold'}>
                      {a.title}
                    </Tag>
                  ))
                ) : (
                  <Tag color="default">None Active</Tag>
                )}
                <Button size="small" type="dashed" onClick={() => setIsAlertOpen(true)}>+ Alert</Button>
              </div>
            </div>
          </Card>

          {/* Modular Longitudinal Tabs */}
          <Card size="small" style={{ borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Tabs
              defaultActiveKey="timeline"
              items={[
                {
                  key: 'timeline',
                  label: (
                    <span>
                      <HistoryOutlined /> Encounters Timeline ({emr.timeline?.length || 0})
                    </span>
                  ),
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 0' }}>
                      {emr.timeline.length === 0 ? (
                        <p style={{ color: '#64748b' }}>No clinical encounters recorded.</p>
                      ) : (
                        emr.timeline.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              padding: '12px 16px',
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <Space>
                                <Tag color={ENCOUNTER_TONES[item.encounter_type] || 'default'}>
                                  {ENCOUNTER_LABELS[item.encounter_type] || item.encounter_type}
                                </Tag>
                                <Text strong>{item.document_id}</Text>
                                <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                                  {new Date(item.date).toLocaleDateString()}
                                </span>
                              </Space>
                              {item.details.status && <StatusBadge status={item.details.status} />}
                            </div>

                            <p style={{ fontWeight: 600, margin: '4px 0', fontSize: '0.92rem' }}>{item.summary}</p>

                            {item.details.notes && (
                              <p style={{ fontSize: '0.88rem', margin: '4px 0', color: '#334155' }}>
                                <strong>Consultation Notes:</strong> {item.details.notes}
                              </p>
                            )}

                            {item.details.vitals && (
                              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '2px 0' }}>
                                <strong>Vitals:</strong>{' '}
                                {item.details.vitals.bloodPressureSystolic &&
                                  `BP: ${item.details.vitals.bloodPressureSystolic}/${item.details.vitals.bloodPressureDiastolic} mmHg | `}
                                {item.details.vitals.pulseBpm && `Pulse: ${item.details.vitals.pulseBpm} bpm | `}
                                {item.details.vitals.temperatureC && `Temp: ${item.details.vitals.temperatureC} °C | `}
                                {item.details.vitals.spo2 && `SpO2: ${item.details.vitals.spo2}%`}
                              </p>
                            )}

                            {item.details.discharge_summary && (
                              <p style={{ fontSize: '0.88rem', margin: '4px 0', color: '#0f766e' }}>
                                <strong>Discharge Summary:</strong> {item.details.discharge_summary}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  ),
                },
                {
                  key: 'problems',
                  label: (
                    <span>
                      <SafetyCertificateOutlined /> Curated Problem List ({emr.curated_problems?.length || 0})
                    </span>
                  ),
                  children: (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                        <Text strong>Clinician-Curated Active & Chronic Problems</Text>
                        {canWriteProblems && (
                          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setIsProblemModalOpen(true)}>
                            Add Diagnosed Problem
                          </Button>
                        )}
                      </div>

                      <Table
                        size="small"
                        dataSource={emr.curated_problems || []}
                        rowKey="id"
                        pagination={false}
                        columns={[
                          {
                            title: 'ICD-10 Code',
                            dataIndex: 'diagnosis_code',
                            key: 'diagnosis_code',
                            render: (code: string) => <Tag color="blue">{code}</Tag>,
                          },
                          {
                            title: 'Diagnosis Title',
                            dataIndex: 'diagnosis_title',
                            key: 'diagnosis_title',
                            render: (text: string) => <strong>{text}</strong>,
                          },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            key: 'status',
                            render: (status: string, rec: CuratedProblem) => (
                              <Select
                                size="small"
                                value={status}
                                style={{ width: 110 }}
                                onChange={(newStatus) =>
                                  updateProblemStatusMutation.mutate({ problemId: rec.id, status: newStatus })
                                }
                                options={[
                                  { label: 'Active', value: 'active' },
                                  { label: 'Chronic', value: 'chronic' },
                                  { label: 'Resolved', value: 'resolved' },
                                  { label: 'Ruled Out', value: 'ruled_out' },
                                ]}
                              />
                            ),
                          },
                          {
                            title: 'Onset Date',
                            dataIndex: 'onset_date',
                            key: 'onset_date',
                            render: (d: string) => d || 'Unspecified',
                          },
                          {
                            title: 'Recorded By',
                            dataIndex: 'author_name',
                            key: 'author_name',
                          },
                          {
                            title: 'Notes',
                            dataIndex: 'notes',
                            key: 'notes',
                            render: (t: string) => t || '—',
                          },
                        ]}
                      />
                    </div>
                  ),
                },
                {
                  key: 'notes',
                  label: (
                    <span>
                      <FileTextOutlined /> Clinical Notes & Addenda ({emr.clinical_notes?.length || 0})
                    </span>
                  ),
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text strong>Signed Clinical Notes, SOAP Rounds & Addenda</Text>
                        {canSignNotes && (
                          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setIsNoteModalOpen(true)}>
                            Write Clinical Note
                          </Button>
                        )}
                      </div>

                      {emr.clinical_notes && emr.clinical_notes.length > 0 ? (
                        emr.clinical_notes.map((n: ClinicalNote) => (
                          <Card
                            key={n.id}
                            size="small"
                            style={{
                              border: n.status === 'draft' ? '1px dashed #f59e0b' : '1px solid #e2e8f0',
                              background: n.is_sensitive ? '#fff1f2' : '#ffffff',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div>
                                <Space>
                                  <Text strong style={{ fontSize: '0.95rem' }}>{n.title}</Text>
                                  <Tag color={n.status === 'signed' ? 'green' : n.status === 'draft' ? 'gold' : 'blue'}>
                                    {n.status.toUpperCase()}
                                  </Tag>
                                  {n.is_sensitive && <Tag color="error">CONFIDENTIAL</Tag>}
                                </Space>
                                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                                  By: <strong>{n.author_name}</strong> ({n.author_role}) • {new Date(n.created_at).toLocaleString()}
                                </div>
                              </div>

                              <Space>
                                {n.status === 'draft' && canSignNotes && (
                                  <Button size="small" type="primary" onClick={() => signNoteMutation.mutate(n.id)}>
                                    Sign & Seal
                                  </Button>
                                )}
                                {n.status === 'signed' && (
                                  <Button
                                    size="small"
                                    onClick={() => {
                                      setSelectedNoteId(n.id);
                                      setIsAddendumModalOpen(true);
                                    }}
                                  >
                                    + Addendum
                                  </Button>
                                )}
                              </Space>
                            </div>

                            <Paragraph style={{ marginTop: 8, whiteSpace: 'pre-wrap', color: '#1e293b' }}>
                              {n.content}
                            </Paragraph>

                            {/* Addenda Section */}
                            {n.addenda && n.addenda.length > 0 && (
                              <div style={{ marginTop: 8, paddingLeft: 12, borderLeft: '3px solid #0284c7' }}>
                                <Text strong style={{ fontSize: '0.8rem', color: '#0369a1' }}>Addenda:</Text>
                                {n.addenda.map((ad) => (
                                  <div key={ad.id} style={{ fontSize: '0.82rem', marginTop: 4, background: '#f0f9ff', padding: '4px 8px', borderRadius: 4 }}>
                                    <span>{ad.content}</span> — <em style={{ color: '#64748b' }}>{ad.author_name} ({new Date(ad.created_at).toLocaleTimeString()})</em>
                                  </div>
                                ))}
                              </div>
                            )}
                          </Card>
                        ))
                      ) : (
                        <p style={{ color: '#64748b' }}>No clinical notes documented yet.</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'meds',
                  label: (
                    <span>
                      <MedicineBoxOutlined /> Medication Profile ({emr.medication_profile?.length || 0})
                    </span>
                  ),
                  children: (
                    <div>
                      <Table
                        size="small"
                        dataSource={emr.medication_profile || []}
                        rowKey="id"
                        pagination={false}
                        columns={[
                          {
                            title: 'Drug Name & Form',
                            dataIndex: 'drug_name',
                            key: 'drug_name',
                            render: (text: string, r: MedicationProfileItem) => (
                              <div>
                                <strong>{text}</strong>
                                {r.is_high_alert && <Tag color="error" style={{ marginLeft: 6 }}>High-Alert</Tag>}
                              </div>
                            ),
                          },
                          {
                            title: 'Dosage / Route',
                            key: 'dose_route',
                            render: (_: any, r: MedicationProfileItem) => `${r.dosage} via ${r.route}`,
                          },
                          {
                            title: 'Frequency & Duration',
                            key: 'freq',
                            render: (_: any, r: MedicationProfileItem) => `${r.frequency} (${r.duration})`,
                          },
                          {
                            title: 'Source',
                            dataIndex: 'source',
                            key: 'source',
                            render: (src: string) => (src === 'ipd_mar' ? <Tag color="purple">Inpatient MAR</Tag> : <Tag color="blue">OPD Rx</Tag>),
                          },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            key: 'status',
                            render: (st: string) => (
                              <Tag color={st === 'dispensed' ? 'green' : st === 'administered' ? 'cyan' : st === 'stopped' ? 'red' : 'gold'}>
                                {st.toUpperCase()}
                              </Tag>
                            ),
                          },
                        ]}
                      />
                    </div>
                  ),
                },
                {
                  key: 'labs',
                  label: (
                    <span>
                      <ExperimentOutlined /> Released Diagnostics ({emr.lab_diagnostics?.length || 0})
                    </span>
                  ),
                  children: (
                    <div>
                      <Table
                        size="small"
                        dataSource={emr.lab_diagnostics || []}
                        rowKey="id"
                        pagination={false}
                        columns={[
                          {
                            title: 'Order ID',
                            dataIndex: 'order_id',
                            key: 'order_id',
                          },
                          {
                            title: 'Test Panel',
                            dataIndex: 'test_type',
                            key: 'test_type',
                            render: (t: string) => <strong>{t}</strong>,
                          },
                          {
                            title: 'Quantitative Result',
                            dataIndex: 'result',
                            key: 'result',
                            render: (res: string, r: LabDiagnosticEntry) => (
                              <div>
                                <Text strong style={{ color: r.critical ? '#e11d48' : r.flagged ? '#d97706' : '#0f172a' }}>
                                  {res || 'Pending verification'}
                                </Text>{' '}
                                {r.unit && <span>{r.unit}</span>}
                              </div>
                            ),
                          },
                          {
                            title: 'Reference Interval',
                            dataIndex: 'reference_range',
                            key: 'reference_range',
                            render: (range: string) => range || 'Standard Range',
                          },
                          {
                            title: 'Flag',
                            key: 'flag',
                            render: (_: any, r: LabDiagnosticEntry) =>
                              r.critical ? (
                                <Tag color="error">CRITICAL</Tag>
                              ) : r.flagged ? (
                                <Tag color="warning">ABNORMAL</Tag>
                              ) : (
                                <Tag color="success">NORMAL</Tag>
                              ),
                          },
                          {
                            title: 'Instrument / Bench',
                            dataIndex: 'instrument_name',
                            key: 'instrument_name',
                            render: (inst: string) => inst || 'Manual / Bench',
                          },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            key: 'status',
                            render: (s: string) => <StatusBadge status={s} />,
                          },
                          {
                            title: 'Review',
                            key: 'review',
                            render: (_: unknown, r: LabDiagnosticEntry) =>
                              (r.status === 'verified' || r.status === 'resulted') &&
                              permissions.includes('lab:order:read') ? (
                                <Button
                                  size="small"
                                  type={r.critical ? 'primary' : 'default'}
                                  danger={Boolean(r.critical)}
                                  loading={reviewLabMutation.isPending}
                                  onClick={() => reviewLabMutation.mutate(r.id)}
                                >
                                  Mark Reviewed
                                </Button>
                              ) : r.status === 'reviewed' ? (
                                <Tag color="success">Reviewed</Tag>
                              ) : null,
                          },
                        ]}
                      />
                    </div>
                  ),
                },
                {
                  key: 'vitals_trends',
                  label: (
                    <span>
                      <HeartOutlined /> Vitals Trends & Growth ({emr.vitals_trends?.length || 0})
                    </span>
                  ),
                  children: (
                    <div>
                      <Table
                        size="small"
                        dataSource={emr.vitals_trends || []}
                        rowKey="id"
                        pagination={false}
                        columns={[
                          {
                            title: 'Timestamp',
                            dataIndex: 'recorded_at',
                            key: 'recorded_at',
                            render: (d: string) => new Date(d).toLocaleString(),
                          },
                          {
                            title: 'BP (mmHg)',
                            key: 'bp',
                            render: (_: any, r: LongitudinalVitalsPoint) =>
                              r.bloodPressureSystolic ? `${r.bloodPressureSystolic}/${r.bloodPressureDiastolic}` : '—',
                          },
                          {
                            title: 'Pulse (bpm)',
                            dataIndex: 'pulseBpm',
                            key: 'pulseBpm',
                            render: (v: number) => v || '—',
                          },
                          {
                            title: 'Temp (°C)',
                            dataIndex: 'temperatureC',
                            key: 'temperatureC',
                            render: (v: number) => v || '—',
                          },
                          {
                            title: 'SpO2 (%)',
                            dataIndex: 'spo2Percent',
                            key: 'spo2Percent',
                            render: (v: number) => (v ? `${v}%` : '—'),
                          },
                          {
                            title: 'BMI (kg/m²)',
                            dataIndex: 'bmi',
                            key: 'bmi',
                            render: (v: number) => v || '—',
                          },
                          {
                            title: 'NEWS2 Score',
                            dataIndex: 'news2_score',
                            key: 'news2_score',
                            render: (score: number) =>
                              score !== null && score !== undefined ? (
                                <Tag color={score >= 7 ? 'magenta' : score >= 5 ? 'red' : score >= 1 ? 'gold' : 'green'}>
                                  Score: {score}
                                </Tag>
                              ) : (
                                '—'
                              ),
                          },
                          {
                            title: 'Source / Author',
                            key: 'source',
                            render: (_: any, r: LongitudinalVitalsPoint) => `${r.source.toUpperCase()} (${r.author_name || 'Nurse'})`,
                          },
                        ]}
                      />
                    </div>
                  ),
                },
                {
                  key: 'history_immunizations',
                  label: (
                    <span>
                      <SafetyCertificateOutlined /> Immunizations & History
                    </span>
                  ),
                  children: (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                      {/* Immunizations */}
                      <Card
                        size="small"
                        title="Immunization Records"
                        extra={<Button size="small" type="primary" onClick={() => setIsImmunizationOpen(true)}>+ Vaccine</Button>}
                      >
                        {emr.immunizations && emr.immunizations.length > 0 ? (
                          emr.immunizations.map((im: ImmunizationRecord) => (
                            <div key={im.id} style={{ padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                              <strong>{im.vaccine_name}</strong> (Dose #{im.dose_number})
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                Given: {new Date(im.administered_at).toLocaleDateString()} by {im.administered_by} | Batch: {im.batch_number || 'N/A'}
                              </div>
                            </div>
                          ))
                        ) : (
                          <p style={{ color: '#64748b' }}>No immunizations logged.</p>
                        )}
                      </Card>

                      {/* Past Medical History */}
                      <Card
                        size="small"
                        title="Past Medical & Surgical History"
                        extra={<Button size="small" type="primary" onClick={() => setIsHistoryOpen(true)}>+ History</Button>}
                      >
                        {emr.past_history && emr.past_history.length > 0 ? (
                          emr.past_history.map((h: PastHistoryItem) => (
                            <div key={h.id} style={{ padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                              <Tag color="cyan">{h.category.toUpperCase()}</Tag> <strong>{h.condition_or_procedure}</strong> ({h.onset_year || 'Year unspecified'})
                              {h.notes && <div style={{ fontSize: '0.78rem', color: '#475569' }}>{h.notes}</div>}
                            </div>
                          ))
                        ) : (
                          <p style={{ color: '#64748b' }}>No past medical history recorded.</p>
                        )}
                      </Card>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      ) : (
        <Card style={{ textAlign: 'center', padding: '3rem 1rem', background: '#f8fafc', borderRadius: 10 }}>
          <SearchOutlined style={{ fontSize: '2.5rem', color: '#94a3b8', marginBottom: 12 }} />
          <Title level={4} style={{ color: '#475569' }}>Select a Patient to Open Longitudinal Chart</Title>
          <Text type="secondary">
            Use the search bar above to query by Patient Full Name, Master MRN, Fayda National ID, or Kebele ID.
          </Text>
        </Card>
      )}

      {/* MODALS */}

      {/* 1. Add Curated Problem Modal */}
      <Modal
        title="Add Clinician-Curated Diagnosed Problem"
        open={isProblemModalOpen}
        onCancel={() => setIsProblemModalOpen(false)}
        onOk={() => problemMutation.mutate(problemForm)}
        confirmLoading={problemMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>ICD-10 Diagnostic Code *</label>
            <Select
              showSearch
              style={{ width: '100%' }}
              placeholder="Search ICD-10 Diagnosis Code or Description"
              value={problemForm.diagnosis_code || undefined}
              onChange={(val) => setProblemForm({ ...problemForm, diagnosis_code: val })}
              options={ICD10_CODES.map((c) => ({
                label: `${c.code} — ${c.description}`,
                value: c.code,
              }))}
            />
          </div>

          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Problem Status</label>
            <Select
              style={{ width: '100%' }}
              value={problemForm.status}
              onChange={(val) => setProblemForm({ ...problemForm, status: val })}
              options={[
                { label: 'Active', value: 'active' },
                { label: 'Chronic Condition', value: 'chronic' },
                { label: 'Resolved', value: 'resolved' },
              ]}
            />
          </div>

          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Onset Date (Optional)</label>
            <Input
              type="date"
              value={problemForm.onset_date}
              onChange={(e) => setProblemForm({ ...problemForm, onset_date: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Clinical Notes</label>
            <Input.TextArea
              rows={2}
              value={problemForm.notes}
              onChange={(e) => setProblemForm({ ...problemForm, notes: e.target.value })}
              placeholder="Diagnostic criteria, severity, staging..."
            />
          </div>
        </div>
      </Modal>

      {/* 2. Write Clinical Note Modal */}
      <Modal
        title="Document Clinical Note"
        open={isNoteModalOpen}
        onCancel={() => setIsNoteModalOpen(false)}
        onOk={() => noteMutation.mutate(noteForm)}
        confirmLoading={noteMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Note Title *</label>
            <Input
              placeholder="e.g. Daily Progress Round / SOAP Note"
              value={noteForm.title}
              onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Note Type</label>
              <Select
                style={{ width: '100%' }}
                value={noteForm.note_type}
                onChange={(val) => setNoteForm({ ...noteForm, note_type: val })}
                options={[
                  { label: 'SOAP Progress Note', value: 'soap_progress' },
                  { label: 'Admission HPI', value: 'admission_hpi' },
                  { label: 'Nursing Assessment', value: 'nursing_assessment' },
                  { label: 'Discharge Summary', value: 'discharge_summary' },
                  { label: 'Consultation Note', value: 'consult_note' },
                ]}
              />
            </div>

            <div>
              <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Save As</label>
              <Select
                style={{ width: '100%' }}
                value={noteForm.is_draft ? 'draft' : 'signed'}
                onChange={(val) => setNoteForm({ ...noteForm, is_draft: val === 'draft' })}
                options={[
                  { label: 'Signed & Sealed', value: 'signed' },
                  { label: 'Draft (Editable)', value: 'draft' },
                ]}
              />
            </div>
          </div>

          <div>
            <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Clinical Content *</label>
            <Input.TextArea
              rows={5}
              placeholder="S: Subjective symptoms&#10;O: Objective examination & findings&#10;A: Assessment&#10;P: Plan & orders"
              value={noteForm.content}
              onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
            />
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={noteForm.is_sensitive}
                onChange={(e) => setNoteForm({ ...noteForm, is_sensitive: e.target.checked })}
              />
              <span style={{ fontWeight: 600, fontSize: '0.85rem', color: '#e11d48' }}>
                Flag as Sensitive / Confidential Clinical Record (Requires Break-Glass to Read)
              </span>
            </label>
          </div>
        </div>
      </Modal>

      {/* 3. Addendum Modal */}
      <Modal
        title="Append Note Addendum"
        open={isAddendumModalOpen}
        onCancel={() => setIsAddendumModalOpen(false)}
        onOk={() => addendumMutation.mutate()}
        confirmLoading={addendumMutation.isPending}
      >
        <Paragraph type="secondary">
          Signed clinical notes cannot be edited. Addenda are permanently appended with your author stamp and timestamp.
        </Paragraph>
        <Input.TextArea
          rows={3}
          placeholder="Addendum notes..."
          value={addendumText}
          onChange={(e) => setAddendumText(e.target.value)}
        />
      </Modal>

      {/* 4. Break-Glass Modal */}
      <Modal
        title="Emergency Break-Glass Authorization"
        open={isBreakGlassOpen}
        onCancel={() => setIsBreakGlassOpen(false)}
        onOk={() => breakGlassMutation.mutate()}
        confirmLoading={breakGlassMutation.isPending}
      >
        <Alert
          type="warning"
          showIcon
          message="Audited Emergency Access"
          description="Accessing confidential patient charts is logged permanently in the security audit journal and subject to review."
          style={{ marginBottom: 12 }}
        />
        <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Reason for Emergency Access *</label>
        <Input.TextArea
          rows={3}
          placeholder="Document clinical emergency, direct care need, or authorization..."
          value={breakGlassReason}
          onChange={(e) => setBreakGlassReason(e.target.value)}
        />
      </Modal>

      {/* 5. Patient Merge Wizard */}
      <Modal
        title="Audited Patient Chart Merge Tool"
        open={isMergeModalOpen}
        onCancel={() => {
          setIsMergeModalOpen(false);
          setSafeguardResult(null);
        }}
        footer={null}
        width={680}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Alert
            type="info"
            message="100% Reversible Merge"
            description="Child encounters, labs, and MAR records are atomically repointed. The retired MRN becomes an alias identifier, and all repointed rows are logged for complete unmerge capability."
          />

          <div>
            <label style={{ fontWeight: 600 }}>Enter Candidate Duplicate Patient MRN / ID to Retire:</label>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Input
                placeholder="Candidate Patient UUID / MRN"
                value={mergeCandidateId}
                onChange={(e) => setMergeCandidateId(e.target.value)}
              />
              <Button type="primary" onClick={() => validateSafeguardsMutation.mutate()} loading={validateSafeguardsMutation.isPending}>
                Verify Safeguards
              </Button>
            </div>
          </div>

          {safeguardResult && (
            <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #cbd5e1' }}>
              <Title level={5}>Merge Safeguards Analysis</Title>
              {safeguardResult.can_merge ? (
                <Tag color="success" icon={<CheckCircleOutlined />}>Safeguards Passed: Safe to Merge</Tag>
              ) : (
                <Tag color="error" icon={<CloseCircleOutlined />}>Merge Blocked by Safety Rules</Tag>
              )}

              {safeguardResult.blocking_reasons.length > 0 && (
                <div style={{ marginTop: 8, color: '#e11d48', fontSize: '0.85rem' }}>
                  <strong>Blocking Issues:</strong>
                  <ul>
                    {safeguardResult.blocking_reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {safeguardResult.warnings.length > 0 && (
                <div style={{ marginTop: 8, color: '#d97706', fontSize: '0.85rem' }}>
                  <strong>Warnings (Demographic Discrepancies):</strong>
                  <ul>
                    {safeguardResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {safeguardResult.can_merge && (
                <div style={{ marginTop: 12 }}>
                  <label style={{ fontWeight: 600 }}>Merge Clinical Justification Reason *</label>
                  <Input.TextArea
                    rows={2}
                    placeholder="e.g. Duplicate MRN created during emergency trauma registration"
                    value={mergeReason}
                    onChange={(e) => setMergeReason(e.target.value)}
                  />
                  <Button
                    type="primary"
                    danger
                    style={{ marginTop: 10, width: '100%' }}
                    disabled={!mergeReason.trim()}
                    loading={mergeMutation.isPending}
                    onClick={() => mergeMutation.mutate()}
                  >
                    Execute Reversible Patient Chart Merge
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* 6. Immunization Modal */}
      <Modal
        title="Record Immunization"
        open={isImmunizationOpen}
        onCancel={() => setIsImmunizationOpen(false)}
        onOk={() => immunizationMutation.mutate(immunizationForm)}
        confirmLoading={immunizationMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontWeight: 600 }}>Vaccine Name *</label>
            <Input
              placeholder="e.g. BCG, Pentavalent, Measles, COVID-19"
              value={immunizationForm.vaccine_name}
              onChange={(e) => setImmunizationForm({ ...immunizationForm, vaccine_name: e.target.value })}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontWeight: 600 }}>Dose Number</label>
              <Input
                type="number"
                value={immunizationForm.dose_number}
                onChange={(e) => setImmunizationForm({ ...immunizationForm, dose_number: Number(e.target.value) })}
              />
            </div>
            <div>
              <label style={{ fontWeight: 600 }}>Batch Number</label>
              <Input
                placeholder="Batch #"
                value={immunizationForm.batch_number}
                onChange={(e) => setImmunizationForm({ ...immunizationForm, batch_number: e.target.value })}
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* 7. Past History Modal */}
      <Modal
        title="Add Past Clinical History"
        open={isHistoryOpen}
        onCancel={() => setIsHistoryOpen(false)}
        onOk={() => historyMutation.mutate(historyForm)}
        confirmLoading={historyMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontWeight: 600 }}>History Category</label>
            <Select
              style={{ width: '100%' }}
              value={historyForm.category}
              onChange={(val) => setHistoryForm({ ...historyForm, category: val })}
              options={[
                { label: 'Past Medical History', value: 'medical' },
                { label: 'Past Surgical Procedures', value: 'surgical' },
                { label: 'Family History', value: 'family' },
                { label: 'Social & Lifestyle History', value: 'social' },
                { label: 'Obstetric / Gynecological', value: 'obstetric' },
              ]}
            />
          </div>
          <div>
            <label style={{ fontWeight: 600 }}>Condition or Procedure *</label>
            <Input
              placeholder="e.g. Appendectomy, Childhood Asthma, Family History of CAD"
              value={historyForm.condition_or_procedure}
              onChange={(e) => setHistoryForm({ ...historyForm, condition_or_procedure: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontWeight: 600 }}>Onset / Procedure Year</label>
            <Input
              placeholder="e.g. 2018"
              value={historyForm.onset_year}
              onChange={(e) => setHistoryForm({ ...historyForm, onset_year: e.target.value })}
            />
          </div>
        </div>
      </Modal>

      {/* 8. Care Alert Modal */}
      <Modal
        title="Activate Patient Care Alert"
        open={isAlertOpen}
        onCancel={() => setIsAlertOpen(false)}
        onOk={() => alertMutation.mutate(alertForm)}
        confirmLoading={alertMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontWeight: 600 }}>Alert Category</label>
            <Select
              style={{ width: '100%' }}
              value={alertForm.category}
              onChange={(val) => setAlertForm({ ...alertForm, category: val })}
              options={[
                { label: 'Isolation / Infectious Flag', value: 'isolation' },
                { label: 'Resuscitation / Code Status', value: 'resuscitation_code' },
                { label: 'Fall Risk', value: 'fall_risk' },
                { label: 'Pressure Ulcer Risk', value: 'pressure_ulcer_risk' },
                { label: 'Critical Allergy Alert', value: 'allergy_critical' },
              ]}
            />
          </div>
          <div>
            <label style={{ fontWeight: 600 }}>Severity</label>
            <Select
              style={{ width: '100%' }}
              value={alertForm.severity}
              onChange={(val) => setAlertForm({ ...alertForm, severity: val })}
              options={[
                { label: 'Medium Risk', value: 'medium' },
                { label: 'High Risk', value: 'high' },
                { label: 'Critical Alert', value: 'critical' },
              ]}
            />
          </div>
          <div>
            <label style={{ fontWeight: 600 }}>Alert Title *</label>
            <Input
              placeholder="e.g. Contact Isolation Required, DNR Code Status, High Fall Risk"
              value={alertForm.title}
              onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
