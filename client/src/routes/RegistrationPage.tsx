import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  Card,
  Button,
  Input,
  Typography,
  Space,
  Row,
  Col,
  Alert,
  Tag,
  Modal,
  Select,
  InputNumber,
  Radio,
  Tooltip,
  Divider,
} from 'antd';
import {
  UserAddOutlined,
  SearchOutlined,
  UserOutlined,
  PhoneOutlined,
  EnvironmentOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
  BarcodeOutlined,
  BranchesOutlined,
  CheckCircleOutlined,
  IdcardOutlined,
  HeartOutlined,
} from '@ant-design/icons';
import {
  PAYER_CATEGORIES,
  ALLERGY_STATUSES,
  ALLERGY_SEVERITIES,
  NATIONAL_ID_TYPES,
  PHONE_OWNER_TYPES,
  formatEthiopianFullName,
  normalizeEthiopianPhone,
  maskPhoneNumber,
  calculateDetailedAge,
  type StructuredAllergy,
  type AllergyStatus,
  type NationalIdType,
  type PhoneOwnerType,
} from '@hms/shared';
import {
  searchPatients,
  quickRegisterUnidentified,
  mergePatients,
  type CreatePatientInput,
  type Patient,
} from '../api/patients';
import { ApiError } from '../lib/api';
import { registerPatient } from '../lib/offlineRegistration';
import { useAuth } from '../auth/AuthContext';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

const EMPTY_FORM: CreatePatientInput = {
  first_name: '',
  father_name: '',
  grandfather_name: '',
  full_name_amharic: '',
  date_of_birth: '',
  dob_estimated: false,
  sex: 'male',
  kebele: '',
  woreda: '',
  phone: '',
  phone_owner: 'self',
  payer_category: 'cash',
  allergy_status: 'unknown',
  allergies_list: [],
  guardian_name: '',
  guardian_phone: '',
  guardian_relationship: '',
  national_id_type: 'kebele_id',
  national_id_number: '',
  treatment_consent: true,
  sms_consent: true,
};

export function RegistrationPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showQuickUnidentified, setShowQuickUnidentified] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [selectedPatientCard, setSelectedPatientCard] = useState<Patient | null>(null);

  const [form, setForm] = useState<CreatePatientInput>(EMPTY_FORM);
  const [duplicateMatches, setDuplicateMatches] = useState<Patient[] | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Structured Allergy State
  const [newSubstance, setNewSubstance] = useState('');
  const [newReaction, setNewReaction] = useState('');
  const [newSeverity, setNewSeverity] = useState<'mild' | 'moderate' | 'severe_anaphylaxis'>('moderate');

  const canRegister = permissions.includes('patient:write');
  const trimmedSearch = searchText.trim();

  // Search requires at least 3 characters
  const searchQuery = useQuery({
    queryKey: ['patients', 'search', trimmedSearch],
    queryFn: () => searchPatients(session!.token, { name: trimmedSearch }),
    enabled: Boolean(session) && trimmedSearch.length >= 3,
  });

  const createMutation = useMutation({
    networkMode: 'always',
    mutationFn: (input: CreatePatientInput) => registerPatient(session!, input),
    onSuccess: (newPatient) => {
      setShowCreateForm(false);
      setForm(EMPTY_FORM);
      setDuplicateMatches(null);
      setOverrideReason('');
      setFormError(null);
      setSelectedPatientCard(newPatient);
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (err: any) => {
      if (err.status === 409 && err.data?.matches) {
        setDuplicateMatches(err.data.matches);
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Failed to register patient');
      }
    },
  });

  const quickUnidentifiedMutation = useMutation({
    mutationFn: (input: { sex?: 'male' | 'female' | 'unknown'; estimated_age?: number }) =>
      quickRegisterUnidentified(session!.token, input),
    onSuccess: (newPatient) => {
      setShowQuickUnidentified(false);
      setSelectedPatientCard(newPatient);
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
  });

  function handleAddAllergy() {
    if (!newSubstance.trim()) return;
    const item: StructuredAllergy = {
      id: `ALLERGY-${Date.now()}`,
      substance: newSubstance.trim(),
      reaction: newReaction.trim() || undefined,
      severity: newSeverity,
      verification_status: 'patient_reported',
      recorded_by: session!.staffId,
      recorded_by_name: session!.name,
      recorded_at: new Date().toISOString(),
    };
    setForm({
      ...form,
      allergy_status: 'listed',
      allergies_list: [...(form.allergies_list || []), item],
    });
    setNewSubstance('');
    setNewReaction('');
  }

  function handleRemoveAllergy(id: string) {
    const remaining = (form.allergies_list || []).filter((a) => a.id !== id);
    setForm({
      ...form,
      allergy_status: remaining.length === 0 ? 'unknown' : 'listed',
      allergies_list: remaining,
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '2rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={2} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserAddOutlined style={{ color: 'var(--color-primary, #0284c7)' }} /> Patient Registration & Identity Master
          </Title>
          <Text type="secondary">
            Ethiopian 3-part naming, structured allergies, collision-safe MRN check digits, duplicate prevention, and patient cards.
          </Text>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {canRegister && (
            <>
              <Button
                danger
                icon={<ThunderboltOutlined />}
                onClick={() => setShowQuickUnidentified(true)}
              >
                Fast-Track Unidentified / Trauma
              </Button>
              <Button
                type="primary"
                icon={<UserAddOutlined />}
                onClick={() => setShowCreateForm(true)}
              >
                + Register New Patient
              </Button>
            </>
          )}
          <Button icon={<BranchesOutlined />} onClick={() => setShowMergeModal(true)}>
            Merge Tool
          </Button>
        </div>
      </div>

      {/* Main Grid: Search & Dedupe on Left, Registration / Details on Right */}
      <div style={{ display: 'grid', gridTemplateColumns: showCreateForm ? '360px 1fr' : '1fr', gap: '1.25rem' }}>
        {/* Search & Master Patient Index */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Title level={4} style={{ margin: 0 }}>Master Patient Index (MPI)</Title>
          <Input
            prefix={<SearchOutlined />}
            placeholder="Search by name, phone, or MRN (min 3 chars)..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            size="large"
            allowClear
          />

          {trimmedSearch.length > 0 && trimmedSearch.length < 3 && (
            <Text type="secondary" style={{ fontSize: '0.82rem' }}>
              Please type at least 3 characters to search.
            </Text>
          )}

          {searchQuery.data && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
              <Text strong>{searchQuery.data.length} patient record(s) found</Text>
              {searchQuery.data.map((p) => (
                <div
                  key={p.id}
                  style={{
                    padding: '12px 14px',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Text strong style={{ fontSize: '0.98rem' }}>{p.full_name}</Text>
                      {p.full_name_amharic && <Tag color="gold">{p.full_name_amharic}</Tag>}
                      <Tag color="cyan">{p.mrn}</Tag>
                      {p.is_unidentified && <Tag color="error">Unidentified</Tag>}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                      <span>Phone: {maskPhoneNumber(p.phone)}</span> • <span>Payer: {p.payer_category?.toUpperCase()}</span>
                      {p.woreda && <span> • {p.woreda}, {p.kebele}</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button size="small" icon={<BarcodeOutlined />} onClick={() => setSelectedPatientCard(p)}>
                      Card
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Create Patient Comprehensive Form */}
        {showCreateForm && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Title level={4} style={{ margin: 0 }}>Register New Master Patient</Title>
              <Button size="small" onClick={() => setShowCreateForm(false)}>Cancel</Button>
            </div>

            {/* Section 1: Ethiopian 3-Part Naming */}
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>1. Patient Naming (Ethiopian Standard)</Text>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Given Name (First) *</label>
                  <Input
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    placeholder="e.g. Almaz"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Father's Name (Middle)</label>
                  <Input
                    value={form.father_name}
                    onChange={(e) => setForm({ ...form, father_name: e.target.value })}
                    placeholder="e.g. Tadesse"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Grandfather's Name</label>
                  <Input
                    value={form.grandfather_name}
                    onChange={(e) => setForm({ ...form, grandfather_name: e.target.value })}
                    placeholder="e.g. Bekele"
                  />
                </div>
              </div>

              <div style={{ marginTop: 8 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Local Script / Amharic Name (Optional)</label>
                <Input
                  value={form.full_name_amharic}
                  onChange={(e) => setForm({ ...form, full_name_amharic: e.target.value })}
                  placeholder="e.g. አልማዝ ታደሰ በቀለ"
                />
              </div>
            </div>

            <Divider style={{ margin: '4px 0' }} />

            {/* Section 2: Demographics & Age */}
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>2. Demographics & Date of Birth</Text>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Date of Birth (YYYY-MM-DD)</label>
                  <Input
                    type="date"
                    value={form.date_of_birth}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Sex / Gender</label>
                  <Select value={form.sex} onChange={(v) => setForm({ ...form, sex: v })} style={{ width: '100%' }}>
                    <Option value="female">Female</Option>
                    <Option value="male">Male</Option>
                    <Option value="other">Other</Option>
                  </Select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 16 }}>
                  <label style={{ fontSize: '0.82rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.dob_estimated}
                      onChange={(e) => setForm({ ...form, dob_estimated: e.target.checked })}
                    />{' '}
                    DOB Estimated (Age only)
                  </label>
                </div>
              </div>
            </div>

            <Divider style={{ margin: '4px 0' }} />

            {/* Section 3: Structured Allergies */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text strong>3. Structured Clinical Allergies</Text>
                <Select
                  value={form.allergy_status}
                  onChange={(v) => setForm({ ...form, allergy_status: v })}
                  style={{ width: 190 }}
                  size="small"
                >
                  <Option value="no_known_allergies">No Known Allergies (NKA)</Option>
                  <Option value="unknown">Unknown / Not Asked</Option>
                  <Option value="listed">Listed Allergies</Option>
                </Select>
              </div>

              {form.allergy_status === 'listed' && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: 10, borderRadius: 6, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.5fr 1fr auto', gap: 6, alignItems: 'center' }}>
                    <Input
                      size="small"
                      placeholder="Substance (e.g. Penicillin)"
                      value={newSubstance}
                      onChange={(e) => setNewSubstance(e.target.value)}
                    />
                    <Input
                      size="small"
                      placeholder="Reaction (e.g. Rash, Anaphylaxis)"
                      value={newReaction}
                      onChange={(e) => setNewReaction(e.target.value)}
                    />
                    <Select
                      size="small"
                      value={newSeverity}
                      onChange={setNewSeverity}
                      style={{ width: '100%' }}
                    >
                      <Option value="mild">Mild</Option>
                      <Option value="moderate">Moderate</Option>
                      <Option value="severe_anaphylaxis">Severe / Anaphylaxis</Option>
                    </Select>
                    <Button size="small" type="primary" onClick={handleAddAllergy}>Add</Button>
                  </div>

                  {form.allergies_list && form.allergies_list.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {form.allergies_list.map((a) => (
                        <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', background: '#fff', padding: '4px 8px', borderRadius: 4, fontSize: '0.8rem' }}>
                          <span><strong>{a.substance}</strong> ({a.severity}) — {a.reaction || 'No reaction notes'}</span>
                          <Button size="small" type="link" danger onClick={() => handleRemoveAllergy(a.id)}>Remove</Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Divider style={{ margin: '4px 0' }} />

            {/* Section 4: Contact, Location & Next of Kin */}
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>4. Contact, Address & Next of Kin</Text>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Phone (+251...)</label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="0911234567"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Phone Owner</label>
                  <Select value={form.phone_owner} onChange={(v) => setForm({ ...form, phone_owner: v })} style={{ width: '100%' }}>
                    <Option value="self">Self</Option>
                    <Option value="guardian_parent">Guardian / Parent</Option>
                    <Option value="spouse">Spouse</Option>
                    <Option value="neighbor_relative">Neighbor / Relative</Option>
                  </Select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Woreda</label>
                  <Input
                    value={form.woreda}
                    onChange={(e) => setForm({ ...form, woreda: e.target.value })}
                    placeholder="Woreda 03"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Kebele</label>
                  <Input
                    value={form.kebele}
                    onChange={(e) => setForm({ ...form, kebele: e.target.value })}
                    placeholder="Kebele 08"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.2fr 1fr', gap: 8, marginTop: 8 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Guardian / Next of Kin Name</label>
                  <Input
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                    placeholder="Next of kin full name"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Guardian Phone</label>
                  <Input
                    value={form.guardian_phone}
                    onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })}
                    placeholder="09..."
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Relationship</label>
                  <Input
                    value={form.guardian_relationship}
                    onChange={(e) => setForm({ ...form, guardian_relationship: e.target.value })}
                    placeholder="Mother / Spouse"
                  />
                </div>
              </div>
            </div>

            {/* Section 5: Payer Category */}
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>5. Primary Payer Tier</Text>
              <Select
                value={form.payer_category}
                onChange={(v) => setForm({ ...form, payer_category: v })}
                style={{ width: '100%' }}
              >
                <Option value="cash">Cash (Fee-for-Service)</Option>
                <Option value="insurance">Community-Based Health Insurance (CBHI) / Private</Option>
                <Option value="corporate">Corporate Credit Sponsor</Option>
                <Option value="free_care">Free Care / Exemption</Option>
              </Select>
            </div>

            {formError && <Alert message={formError} type="error" showIcon />}

            {/* Duplicate Candidates Alert & Override */}
            {duplicateMatches && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: 12, borderRadius: 6 }}>
                <Title level={5} style={{ color: '#b45309', margin: '0 0 6px 0' }}>
                  Potential Duplicate Patient(s) Found
                </Title>
                <Paragraph style={{ fontSize: '0.82rem', margin: '0 0 8px 0' }}>
                  The following active records share a similar name, phone, or DOB. If this is a distinct individual, enter an override reason:
                </Paragraph>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                  {duplicateMatches.map((m) => (
                    <div key={m.id} style={{ fontSize: '0.8rem', background: '#fff', padding: 6, borderRadius: 4 }}>
                      <strong>{m.full_name}</strong> ({m.mrn}) • Phone: {m.phone} • DOB: {m.date_of_birth}
                    </div>
                  ))}
                </div>
                <Input
                  placeholder="Enter duplicate override reason (e.g. Confirmed different person by National ID / Kebele)..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
              </div>
            )}

            <Button
              type="primary"
              size="large"
              onClick={() => {
                createMutation.mutate({
                  ...form,
                  override_duplicate_reason: overrideReason || undefined,
                });
              }}
              loading={createMutation.isPending}
              disabled={!form.first_name?.trim() && !form.full_name?.trim()}
            >
              Save Master Patient & Generate Check-Digit MRN
            </Button>
          </div>
        )}
      </div>

      {/* Quick Unidentified / Trauma Modal */}
      <Modal
        title="Fast-Track Unidentified / Emergency Patient"
        open={showQuickUnidentified}
        onCancel={() => setShowQuickUnidentified(false)}
        footer={null}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Paragraph type="secondary">
            Fast-tracks an acute trauma or unconscious patient with placeholder demographics and a temporary sequence identifier. Care is never blocked.
          </Paragraph>
          <Button
            type="primary"
            danger
            onClick={() => quickUnidentifiedMutation.mutate({ sex: 'male', estimated_age: 30 })}
            loading={quickUnidentifiedMutation.isPending}
          >
            Register "Unknown Male (Adult)"
          </Button>
          <Button
            type="primary"
            danger
            onClick={() => quickUnidentifiedMutation.mutate({ sex: 'female', estimated_age: 30 })}
            loading={quickUnidentifiedMutation.isPending}
          >
            Register "Unknown Female (Adult)"
          </Button>
          <Button
            onClick={() => quickUnidentifiedMutation.mutate({ sex: 'unknown' })}
            loading={quickUnidentifiedMutation.isPending}
          >
            Register "Unknown Person (Generic)"
          </Button>
        </div>
      </Modal>

      {/* Patient Card / Barcode Modal */}
      {selectedPatientCard && (
        <Modal
          title="Patient Hospital Identification Card"
          open={Boolean(selectedPatientCard)}
          onCancel={() => setSelectedPatientCard(null)}
          footer={[
            <Button key="close" type="primary" onClick={() => setSelectedPatientCard(null)}>
              Done
            </Button>,
          ]}
        >
          <div style={{ border: '2px solid #0284c7', borderRadius: 8, padding: 16, background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
              <Text strong style={{ fontSize: '1.05rem', color: '#0284c7' }}>HOSPITAL MANAGEMENT SYSTEM</Text>
              <Tag color="blue">{selectedPatientCard.payer_category?.toUpperCase()}</Tag>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <Title level={4} style={{ margin: 0 }}>{selectedPatientCard.full_name}</Title>
                {selectedPatientCard.full_name_amharic && <Text strong>{selectedPatientCard.full_name_amharic}</Text>}
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  DOB: {selectedPatientCard.date_of_birth || 'Estimated'} • Sex: {selectedPatientCard.sex}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <Text strong style={{ fontSize: '1.1rem', letterSpacing: 1 }}>{selectedPatientCard.mrn}</Text>
                <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#94a3b8' }}>*BARCODE-CODE128*</div>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Merge Tool Modal */}
      <MergePatientsModal
        open={showMergeModal}
        onClose={() => setShowMergeModal(false)}
        onMerged={() => {
          void queryClient.invalidateQueries({ queryKey: ['patients'] });
        }}
      />
    </div>
  );
}

function MergePatientsModal({
  open,
  onClose,
  onMerged,
}: {
  open: boolean;
  onClose: () => void;
  onMerged: () => void;
}) {
  const { session } = useAuth();
  const [survivorId, setSurvivorId] = useState('');
  const [retiredId, setRetiredId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mergeMutation = useMutation({
    mutationFn: () =>
      mergePatients(session!.token, {
        survivor_id: survivorId,
        retired_id: retiredId,
        reason,
      }),
    onSuccess: () => {
      onClose();
      onMerged();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Merge failed'),
  });

  return (
    <Modal
      title="Audited Master Patient Merge Tool"
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (!survivorId || !retiredId || !reason.trim()) {
          setError('Please specify both patient IDs and a reason');
          return;
        }
        mergeMutation.mutate();
      }}
      confirmLoading={mergeMutation.isPending}
      okText="Confirm Merge & Relink Records"
      okButtonProps={{ danger: true }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Paragraph type="secondary">
          Merges a duplicate record into the primary survivor record. All past OPD encounters, admissions, lab orders, prescriptions, and bills are re-linked to the survivor. The retired MRN is permanently aliased.
        </Paragraph>
        <div>
          <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Survivor Patient ID (Kept Active)</label>
          <Input value={survivorId} onChange={(e) => setSurvivorId(e.target.value)} placeholder="UUID of primary record" />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Retired Patient ID (Duplicate)</label>
          <Input value={retiredId} onChange={(e) => setRetiredId(e.target.value)} placeholder="UUID of duplicate record to retire" />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Audited Merge Reason</label>
          <Input.TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Registered twice under spelling variation" />
        </div>
        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}
