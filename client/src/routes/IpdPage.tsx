import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InpatientMedicationOrder, MarAdministrationRecord } from '@hms/shared';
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
  Divider,
  Tabs,
  Modal,
  Select,
  Radio,
  Slider,
  Tooltip,
  Badge,
} from 'antd';
import {
  AuditOutlined,
  UserOutlined,
  HeartOutlined,
  MedicineBoxOutlined,
  CheckCircleOutlined,
  SearchOutlined,
  HomeOutlined,
  SwapOutlined,
  ClearOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  PlusOutlined,
  CheckOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import type { Vitals, BedTier, AdmissionUrgency, DischargeType } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { listWard, type Bed } from '../api/beds';
import {
  admitPatient,
  chartRounds,
  chartVitals,
  dischargePatient,
  listActiveAdmissions,
  createAdmissionOrder,
  listPendingAdmissionOrders,
  transferBed,
  updateBedCleaningStatus,
  addVitalsObservation,
  addNursingNote,
  addProgressNote,
  getAdmissionTimeline,
  createInpatientMedOrder,
  listInpatientMedOrders,
  administerMarDose,
  listMarAdministrations,
  getDischargeClearance,
  createSbarHandover,
  acknowledgeSbarHandover,
  listWardHandovers,
  type Admission,
} from '../api/admissions';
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

export function IpdPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'ward_board' | 'orders' | 'bedside' | 'mar' | 'handover'>('ward_board');
  const [selectedAdmission, setSelectedAdmission] = useState<Admission | null>(null);
  const [selectedWardFilter, setSelectedWardFilter] = useState<string>('all');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showDischargeModal, setShowDischargeModal] = useState(false);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [showNewMedOrderModal, setShowNewMedOrderModal] = useState(false);

  // Queries
  const bedsQuery = useQuery({ queryKey: ['beds'], queryFn: () => listWard(session!.token), enabled: Boolean(session) });
  const admissionsQuery = useQuery({ queryKey: ['admissions', 'active'], queryFn: () => listActiveAdmissions(session!.token), enabled: Boolean(session) });
  const ordersQuery = useQuery({ queryKey: ['admissions', 'orders', 'pending'], queryFn: () => listPendingAdmissionOrders(session!.token), enabled: Boolean(session) });
  
  const timelineQuery = useQuery({
    queryKey: ['admissions', 'timeline', selectedAdmission?.id],
    queryFn: () => getAdmissionTimeline(session!.token, selectedAdmission!.id),
    enabled: Boolean(session && selectedAdmission),
  });

  const medOrdersQuery = useQuery({
    queryKey: ['admissions', 'med-orders', selectedAdmission?.id],
    queryFn: () => listInpatientMedOrders(session!.token, selectedAdmission!.id),
    enabled: Boolean(session && selectedAdmission),
  });

  const marQuery = useQuery({
    queryKey: ['admissions', 'mar', selectedAdmission?.id],
    queryFn: () => listMarAdministrations(session!.token, selectedAdmission!.id),
    enabled: Boolean(session && selectedAdmission),
  });

  const clearanceQuery = useQuery({
    queryKey: ['admissions', 'clearance', selectedAdmission?.id],
    queryFn: () => getDischargeClearance(session!.token, selectedAdmission!.id),
    enabled: Boolean(session && selectedAdmission && showDischargeModal),
  });

  const handoversQuery = useQuery({
    queryKey: ['admissions', 'handovers', selectedWardFilter],
    queryFn: () => (selectedWardFilter !== 'all' ? listWardHandovers(session!.token, selectedWardFilter) : Promise.resolve([])),
    enabled: Boolean(session && selectedWardFilter !== 'all'),
  });

  // Bed cleaning mutation
  const cleaningMutation = useMutation({
    mutationFn: ({ bedId, action }: { bedId: string; action: 'request_cleaning' | 'start_cleaning' | 'complete_cleaning' }) =>
      updateBedCleaningStatus(session!.token, bedId, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beds'] });
    },
  });

  const canCreateOrder = permissions.includes('admission:order:create') || permissions.includes('opd:visit:consultation:update');
  const canAdmit = permissions.includes('admission:create');
  const canChartVitals = permissions.includes('admission:chart:vitals');
  const canChartNursing = permissions.includes('admission:chart:nursing');
  const canChartRounds = permissions.includes('admission:chart:rounds');
  const canAdministerMar = permissions.includes('admission:mar:administer');
  const canTransfer = permissions.includes('admission:transfer');
  const canDischarge = permissions.includes('admission:discharge');
  const canCleanBed = permissions.includes('bed:clean') || permissions.includes('admission:create');
  const canHandover = permissions.includes('ipd:handover');

  const beds = bedsQuery.data || [];
  const activeAdmissions = admissionsQuery.data || [];
  const pendingOrders = ordersQuery.data || [];

  const filteredBeds = selectedWardFilter === 'all' ? beds : beds.filter((b) => b.ward_id === selectedWardFilter);
  const occupiedCount = beds.filter((b) => b.status === 'occupied').length;
  const availableCount = beds.filter((b) => b.status === 'available').length;
  const cleaningCount = beds.filter((b) => b.status === 'needs_cleaning' || b.status === 'cleaning').length;
  const occupancyRate = beds.length > 0 ? Math.round((occupiedCount / beds.length) * 100) : 0;

  // Distinct wards
  const wards = Array.from(new Set(beds.map((b) => ({ id: b.ward_id || 'w1', name: b.ward_name })))).filter(
    (v, i, a) => a.findIndex((t) => t.id === v.id) === i
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '2.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={2} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <HomeOutlined style={{ color: 'var(--color-primary, #0284c7)' }} />
            Inpatient Department (IPD) & Ward Management
          </Title>
          <Text type="secondary">
            Bed matrix, admission orders, multi-disciplinary bedside charting, MAR administration, SBAR handovers, and gated discharge clearance.
          </Text>
        </div>

        <Space>
          {canCreateOrder && (
            <Button type="primary" icon={<FileTextOutlined />} onClick={() => setShowOrderModal(true)}>
              + Doctor Admission Order
            </Button>
          )}
          {canHandover && selectedWardFilter !== 'all' && (
            <Button icon={<SwapOutlined />} onClick={() => setShowHandoverModal(true)}>
              SBAR Shift Handover
            </Button>
          )}
        </Space>
      </div>

      {/* Ward Metric Badges */}
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #10b981' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Available Beds</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#10b981' }}>{availableCount}</Title>
          </Card>
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #f59e0b' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Occupied Beds</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#f59e0b' }}>{occupiedCount}</Title>
          </Card>
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #06b6d4' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Needs / In Cleaning</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#06b6d4' }}>{cleaningCount}</Title>
          </Card>
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #8b5cf6' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Occupancy Rate</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#8b5cf6' }}>{occupancyRate}%</Title>
          </Card>
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #ef4444' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Pending Orders</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#ef4444' }}>{pendingOrders.length}</Title>
          </Card>
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Card size="small" style={{ textAlign: 'center', borderLeft: '4px solid #64748b' }}>
            <Text type="secondary" style={{ fontSize: '0.78rem' }}>Total Capacity</Text>
            <Title level={3} style={{ margin: '4px 0 0 0', color: '#64748b' }}>{beds.length}</Title>
          </Card>
        </Col>
      </Row>

      {/* Main Tabs */}
      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as typeof activeTab)}
        type="card"
        items={[
          {
            key: 'ward_board',
            label: `Ward & Bed Board (${beds.length})`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Ward Filter */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Space>
                    <Text strong>Filter Ward:</Text>
                    <Select value={selectedWardFilter} onChange={setSelectedWardFilter} style={{ width: 180 }}>
                      <Option value="all">All Wards & Units</Option>
                      {wards.map((w) => (
                        <Option key={w.id} value={w.id}>{w.name}</Option>
                      ))}
                    </Select>
                  </Space>
                  <Text type="secondary" style={{ fontSize: '0.82rem' }}>
                    Click an occupied bed to open bedside chart, or click cleaning action on dirty beds.
                  </Text>
                </div>

                {/* Bed Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                  {filteredBeds.map((bed) => {
                    const occupantAdmission = activeAdmissions.find((a) => a.bed_id === bed.id);
                    const isOccupied = bed.status === 'occupied';
                    const isDirty = bed.status === 'needs_cleaning';
                    const isCleaning = bed.status === 'cleaning';

                    let bgColor = '#f8fafc';
                    let borderColor = '#e2e8f0';
                    if (isOccupied) {
                      bgColor = '#fffbeb';
                      borderColor = '#fde68a';
                    } else if (bed.status === 'available') {
                      bgColor = '#f0fdf4';
                      borderColor = '#bbf7d0';
                    } else if (isDirty || isCleaning) {
                      bgColor = '#f0f9ff';
                      borderColor = '#bae6fd';
                    }

                    return (
                      <div
                        key={bed.id}
                        style={{
                          background: bgColor,
                          border: `1.5px solid ${borderColor}`,
                          borderRadius: 8,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 8,
                          cursor: isOccupied ? 'pointer' : 'default',
                          transition: 'all 0.2s ease',
                          boxShadow: selectedAdmission?.bed_id === bed.id ? '0 0 0 2px var(--color-primary)' : 'none',
                        }}
                        onClick={() => {
                          if (occupantAdmission) {
                            setSelectedAdmission(occupantAdmission);
                            setActiveTab('bedside');
                          }
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <Text strong style={{ fontSize: '0.95rem' }}>{bed.ward_name} — {bed.bed_id}</Text>
                            {bed.is_isolation && <Tag color="red" style={{ marginLeft: 6 }}>Isolation</Tag>}
                            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Tier: {bed.tier || 'General'}</div>
                          </div>
                          <StatusBadge status={bed.status} />
                        </div>

                        {isOccupied && (
                          <div style={{ background: '#ffffff', padding: '6px 8px', borderRadius: 6, border: '1px solid #fde68a' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{bed.occupant_name || occupantAdmission?.full_name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>MRN: {bed.occupant_mrn || occupantAdmission?.mrn}</div>
                          </div>
                        )}

                        {/* Bed Cleaning Actions */}
                        {isDirty && canCleanBed && (
                          <Button
                            size="small"
                            type="primary"
                            icon={<ClearOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              cleaningMutation.mutate({ bedId: bed.id, action: 'start_cleaning' });
                            }}
                          >
                            Start Cleaning
                          </Button>
                        )}
                        {isCleaning && canCleanBed && (
                          <Button
                            size="small"
                            type="primary"
                            style={{ background: '#10b981', borderColor: '#10b981' }}
                            icon={<CheckCircleOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              cleaningMutation.mutate({ bedId: bed.id, action: 'complete_cleaning' });
                            }}
                          >
                            Complete Cleaning
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ),
          },
          {
            key: 'orders',
            label: `Admission Orders (${pendingOrders.length})`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Title level={4} style={{ margin: 0 }}>Pending Doctor Admission Orders</Title>
                <Paragraph type="secondary">
                  Nurses admit patients against documented clinical orders. In emergencies, override is audited.
                </Paragraph>

                {pendingOrders.length === 0 ? (
                  <Alert message="No pending admission orders" type="info" showIcon />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {pendingOrders.map((order) => (
                      <div
                        key={order.id}
                        style={{
                          padding: 14,
                          background: '#fff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Text strong style={{ fontSize: '1rem' }}>{order.patient_name}</Text>
                            <Tag color="cyan">{order.mrn}</Tag>
                            <Tag color={order.urgency === 'emergency' ? 'red' : 'blue'}>{order.urgency.toUpperCase()}</Tag>
                            <Tag color="purple">{order.target_bed_tier?.toUpperCase() || 'GENERAL'}</Tag>
                          </div>
                          <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: 4 }}>
                            <strong>Indication:</strong> {order.clinical_indication} | <strong>Ordered by:</strong> Dr. {order.admitting_doctor_name}
                            {order.target_ward_name && <span> | <strong>Target Ward:</strong> {order.target_ward_name}</span>}
                          </div>
                        </div>

                        {canAdmit && (
                          <Button
                            type="primary"
                            icon={<AuditOutlined />}
                            onClick={() => {
                              // Pre-populate admit workflow
                              setShowOrderModal(false);
                              // Trigger admit dialog for this order
                              const targetBed = beds.find((b) => b.status === 'available');
                              if (!targetBed) {
                                alert('No available bed currently. Please clear or clean a bed first.');
                                return;
                              }
                              admitPatient(session!.token, {
                                patient_id: order.patient_id,
                                ward_id: targetBed.ward_id || 'w1',
                                bed_id: targetBed.id,
                                admission_order_id: order.id,
                              }).then(() => {
                                queryClient.invalidateQueries({ queryKey: ['admissions'] });
                                queryClient.invalidateQueries({ queryKey: ['beds'] });
                                queryClient.invalidateQueries({ queryKey: ['admissions', 'orders'] });
                              });
                            }}
                          >
                            Assign Bed & Admit
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ),
          },
          {
            key: 'bedside',
            label: `Bedside Charting ${selectedAdmission ? `(${selectedAdmission.full_name})` : ''}`,
            children: selectedAdmission ? (
              <BedsideCareDashboard
                admission={selectedAdmission}
                timeline={timelineQuery.data}
                onRefresh={() => {
                  queryClient.invalidateQueries({ queryKey: ['admissions', 'timeline', selectedAdmission.id] });
                  queryClient.invalidateQueries({ queryKey: ['admissions'] });
                }}
                onOpenTransfer={() => setShowTransferModal(true)}
                onOpenDischarge={() => setShowDischargeModal(true)}
                canChartVitals={canChartVitals}
                canChartNursing={canChartNursing}
                canChartRounds={canChartRounds}
                canTransfer={canTransfer}
                canDischarge={canDischarge}
              />
            ) : (
              <Alert message="Select an admitted patient from the Ward Board or Active Admissions list to view chart." type="info" showIcon />
            ),
          },
          {
            key: 'mar',
            label: `Medication Administration (MAR) ${selectedAdmission ? `(${selectedAdmission.full_name})` : ''}`,
            children: selectedAdmission ? (
              <MarDashboard
                admission={selectedAdmission}
                medOrders={medOrdersQuery.data || []}
                marRecords={marQuery.data || []}
                canPrescribe={canChartRounds}
                canAdminister={canAdministerMar}
                onOpenNewMedOrder={() => setShowNewMedOrderModal(true)}
                onRefresh={() => {
                  queryClient.invalidateQueries({ queryKey: ['admissions', 'mar', selectedAdmission.id] });
                  queryClient.invalidateQueries({ queryKey: ['admissions', 'med-orders', selectedAdmission.id] });
                }}
              />
            ) : (
              <Alert message="Select an admitted patient to view the Medication Administration Record (MAR)." type="info" showIcon />
            ),
          },
          {
            key: 'handover',
            label: 'SBAR Shift Handovers',
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Title level={4} style={{ margin: 0 }}>SBAR Ward Shift Handovers</Title>
                  {selectedWardFilter === 'all' && (
                    <Text type="secondary">Select a specific ward from the filter above to view handovers.</Text>
                  )}
                </div>

                {handoversQuery.data && handoversQuery.data.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {handoversQuery.data.map((h) => (
                      <Card key={h.id} size="small" style={{ borderLeft: '4px solid #0284c7' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <Space>
                            <Tag color="blue">{h.shift_type.toUpperCase()} SHIFT</Tag>
                            <Text strong>{h.shift_date}</Text>
                            <Text type="secondary">Handover by: {h.handover_from_name}</Text>
                          </Space>
                          {h.acknowledged_at ? (
                            <Tag color="success">Acknowledged by {h.handover_to_name}</Tag>
                          ) : (
                            canHandover && (
                              <Button
                                size="small"
                                type="primary"
                                onClick={() => {
                                  acknowledgeSbarHandover(session!.token, h.id).then(() => {
                                    queryClient.invalidateQueries({ queryKey: ['admissions', 'handovers'] });
                                  });
                                }}
                              >
                                Acknowledge & Take Over
                              </Button>
                            )
                          )}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: '0.85rem' }}>
                          <div><strong>Situation:</strong> {h.situation}</div>
                          <div><strong>Background:</strong> {h.background}</div>
                          <div><strong>Assessment:</strong> {h.assessment}</div>
                          <div><strong>Recommendation:</strong> {h.recommendation}</div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <Alert message="No SBAR handovers logged for this ward yet." type="info" showIcon />
                )}
              </div>
            ),
          },
        ]}
      />

      {/* Admission Order Modal */}
      <DoctorAdmissionOrderModal
        open={showOrderModal}
        onCancel={() => setShowOrderModal(false)}
        onSaved={() => {
          setShowOrderModal(false);
          queryClient.invalidateQueries({ queryKey: ['admissions', 'orders'] });
        }}
      />

      {/* Bed Transfer Modal */}
      {selectedAdmission && (
        <BedTransferModal
          open={showTransferModal}
          admission={selectedAdmission}
          availableBeds={beds.filter((b) => b.status === 'available')}
          onCancel={() => setShowTransferModal(false)}
          onTransferred={(updated) => {
            setSelectedAdmission(updated);
            setShowTransferModal(false);
            queryClient.invalidateQueries({ queryKey: ['admissions'] });
            queryClient.invalidateQueries({ queryKey: ['beds'] });
          }}
        />
      )}

      {/* Discharge Modal with Clearance Gates */}
      {selectedAdmission && (
        <DischargeClearanceModal
          open={showDischargeModal}
          admission={selectedAdmission}
          clearance={clearanceQuery.data}
          onCancel={() => setShowDischargeModal(false)}
          onDischarged={() => {
            setShowDischargeModal(false);
            setSelectedAdmission(null);
            queryClient.invalidateQueries({ queryKey: ['admissions'] });
            queryClient.invalidateQueries({ queryKey: ['beds'] });
          }}
        />
      )}

      {/* Inpatient Med Order Modal */}
      {selectedAdmission && (
        <InpatientMedOrderModal
          open={showNewMedOrderModal}
          admission={selectedAdmission}
          onCancel={() => setShowNewMedOrderModal(false)}
          onSaved={() => {
            setShowNewMedOrderModal(false);
            queryClient.invalidateQueries({ queryKey: ['admissions', 'med-orders', selectedAdmission.id] });
          }}
        />
      )}

      {/* SBAR Handover Modal */}
      <SbarHandoverModal
        open={showHandoverModal}
        wardId={selectedWardFilter !== 'all' ? selectedWardFilter : wards[0]?.id || ''}
        onCancel={() => setShowHandoverModal(false)}
        onSaved={() => {
          setShowHandoverModal(false);
          queryClient.invalidateQueries({ queryKey: ['admissions', 'handovers'] });
        }}
      />
    </div>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Bedside Care Dashboard
// ----------------------------------------------------------------------------
function BedsideCareDashboard({
  admission,
  timeline,
  onRefresh,
  onOpenTransfer,
  onOpenDischarge,
  canChartVitals,
  canChartNursing,
  canChartRounds,
  canTransfer,
  canDischarge,
}: {
  admission: Admission;
  timeline?: Awaited<ReturnType<typeof getAdmissionTimeline>>;
  onRefresh: () => void;
  onOpenTransfer: () => void;
  onOpenDischarge: () => void;
  canChartVitals: boolean;
  canChartNursing: boolean;
  canChartRounds: boolean;
  canTransfer: boolean;
  canDischarge: boolean;
}) {
  const { session } = useAuth();
  const [vitalsForm, setVitalsForm] = useState<Record<keyof Vitals, string>>(EMPTY_VITALS);
  const [vitalsNotes, setVitalsNotes] = useState('');
  const [nursingNote, setNursingNote] = useState('');
  const [nursingCategory, setNursingCategory] = useState<'routine_care' | 'wound_dressing' | 'intake_output' | 'incident' | 'doctor_communication'>('routine_care');
  const [painScore, setPainScore] = useState<number>(0);
  const [fluidIntake, setFluidIntake] = useState<string>('');
  const [fluidOutput, setFluidOutput] = useState<string>('');

  const [soapSubjective, setSoapSubjective] = useState('');
  const [soapObjective, setSoapObjective] = useState('');
  const [soapAssessment, setSoapAssessment] = useState('');
  const [soapPlan, setSoapPlan] = useState('');
  const [dietOrders, setDietOrders] = useState('');

  const vitalsMutation = useMutation({
    mutationFn: () => addVitalsObservation(session!.token, admission.id, { vitals: toVitalsPayload(vitalsForm), notes: vitalsNotes }),
    onSuccess: () => {
      setVitalsForm(EMPTY_VITALS);
      setVitalsNotes('');
      onRefresh();
    },
  });

  const nursingMutation = useMutation({
    mutationFn: () =>
      addNursingNote(session!.token, admission.id, {
        category: nursingCategory,
        note: nursingNote,
        pain_score: painScore,
        fluid_intake_ml: fluidIntake ? Number(fluidIntake) : undefined,
        fluid_output_ml: fluidOutput ? Number(fluidOutput) : undefined,
      }),
    onSuccess: () => {
      setNursingNote('');
      setFluidIntake('');
      setFluidOutput('');
      onRefresh();
    },
  });

  const roundsMutation = useMutation({
    mutationFn: () =>
      addProgressNote(session!.token, admission.id, {
        subjective: soapSubjective,
        objective: soapObjective,
        assessment: soapAssessment,
        plan: soapPlan,
        diet_orders: dietOrders,
      }),
    onSuccess: () => {
      setSoapSubjective('');
      setSoapObjective('');
      setSoapAssessment('');
      setSoapPlan('');
      setDietOrders('');
      onRefresh();
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Patient Header Banner */}
      <Card size="small" style={{ background: '#f8fafc', borderLeft: '4px solid var(--color-primary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Title level={4} style={{ margin: 0 }}>{admission.full_name}</Title>
              {admission.full_name_amharic && <Tag color="gold">{admission.full_name_amharic}</Tag>}
              <Tag color="cyan">{admission.mrn}</Tag>
              <Tag color="blue">{admission.ward_name} — {admission.bed_code}</Tag>
              <Tag color="purple">Payer: {admission.payer_category?.toUpperCase() || 'CASH'}</Tag>
            </div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 4 }}>
              Admitted on: {new Date(admission.admit_date).toLocaleString()} • Deposit: ETB {admission.deposit_amount || 0}
            </div>
          </div>

          <Space>
            {canTransfer && (
              <Button icon={<SwapOutlined />} onClick={onOpenTransfer}>
                Bed Transfer
              </Button>
            )}
            {canDischarge && (
              <Button type="primary" danger icon={<CheckCircleOutlined />} onClick={onOpenDischarge}>
                Discharge Clearance
              </Button>
            )}
          </Space>
        </div>
      </Card>

      {/* Bedside Action Tabs */}
      <Tabs
        type="line"
        items={[
          {
            key: 'vitals',
            label: 'Vitals & NEWS2 Charting',
            children: (
              <div style={{ display: 'grid', gridTemplateColumns: canChartVitals ? '360px 1fr' : '1fr', gap: 16 }}>
                {canChartVitals && (
                  <Card size="small" title="Chart Bedside Vitals" style={{ background: '#fff' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Temp (°C)</label>
                          <Input
                            value={vitalsForm.temperatureC}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: e.target.value })}
                            placeholder="37.0"
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Pulse (bpm)</label>
                          <Input
                            value={vitalsForm.pulseBpm}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, pulseBpm: e.target.value })}
                            placeholder="75"
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Resp Rate (/min)</label>
                          <Input
                            value={vitalsForm.respiratoryRate}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: e.target.value })}
                            placeholder="16"
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>SpO2 (%)</label>
                          <Input
                            value={vitalsForm.spo2}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: e.target.value })}
                            placeholder="98"
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>BP Systolic</label>
                          <Input
                            value={vitalsForm.bloodPressureSystolic}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSystolic: e.target.value })}
                            placeholder="120"
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>BP Diastolic</label>
                          <Input
                            value={vitalsForm.bloodPressureDiastolic}
                            onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDiastolic: e.target.value })}
                            placeholder="80"
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Clinical Notes</label>
                        <Input.TextArea
                          rows={2}
                          value={vitalsNotes}
                          onChange={(e) => setVitalsNotes(e.target.value)}
                          placeholder="Bedside observation notes..."
                        />
                      </div>

                      <Button
                        type="primary"
                        loading={vitalsMutation.isPending}
                        onClick={() => vitalsMutation.mutate()}
                      >
                        Save Vitals Observation
                      </Button>
                    </div>
                  </Card>
                )}

                {/* Vitals History Table */}
                <Card size="small" title="Vitals & NEWS2 Longitudinal Trend">
                  {timeline?.vitals && timeline.vitals.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {timeline.vitals.map((v) => {
                        const vit = typeof v.vitals === 'string' ? JSON.parse(v.vitals) : v.vitals;
                        const news = typeof v.news2 === 'string' ? JSON.parse(v.news2) : v.news2;
                        return (
                          <div key={v.id} style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <Space>
                                <Text strong>{new Date(v.observed_at).toLocaleTimeString()}</Text>
                                <Tag color="blue">{vit.bloodPressureSystolic}/{vit.bloodPressureDiastolic} mmHg</Tag>
                                <Tag color="cyan">Pulse: {vit.pulseBpm} bpm</Tag>
                                <Tag color="green">SpO2: {vit.spo2}%</Tag>
                                <Tag color="orange">Temp: {vit.temperatureC}°C</Tag>
                                {news && <Tag color={news.riskLevel === 'high' ? 'red' : 'purple'}>NEWS2: {news.score}</Tag>}
                              </Space>
                              {v.notes && <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: 4 }}>Note: {v.notes}</div>}
                            </div>
                            <Text type="secondary" style={{ fontSize: '0.75rem' }}>By: {v.author_name}</Text>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <Alert message="No vitals recorded yet" type="info" showIcon />
                  )}
                </Card>
              </div>
            ),
          },
          {
            key: 'nursing',
            label: 'Nursing Notes & Fluid Balance',
            children: (
              <div style={{ display: 'grid', gridTemplateColumns: canChartNursing ? '360px 1fr' : '1fr', gap: 16 }}>
                {canChartNursing && (
                  <Card size="small" title="Add Nursing Note">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Category</label>
                        <Select value={nursingCategory} onChange={setNursingCategory} style={{ width: '100%' }}>
                          <Option value="routine_care">Routine Nursing Care</Option>
                          <Option value="wound_dressing">Wound Dressing / Procedure</Option>
                          <Option value="intake_output">Fluid Intake & Output</Option>
                          <Option value="incident">Clinical Incident / Fall</Option>
                          <Option value="doctor_communication">Doctor Communication</Option>
                        </Select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Pain Score (0 - 10): {painScore}</label>
                        <Slider min={0} max={10} value={painScore} onChange={setPainScore} />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Intake (mL)</label>
                          <Input value={fluidIntake} onChange={(e) => setFluidIntake(e.target.value)} placeholder="500" />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Output (mL)</label>
                          <Input value={fluidOutput} onChange={(e) => setFluidOutput(e.target.value)} placeholder="400" />
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Nursing Observation *</label>
                        <Input.TextArea
                          rows={3}
                          value={nursingNote}
                          onChange={(e) => setNursingNote(e.target.value)}
                          placeholder="Detailed nursing care note..."
                        />
                      </div>

                      <Button type="primary" loading={nursingMutation.isPending} disabled={!nursingNote.trim()} onClick={() => nursingMutation.mutate()}>
                        Save Nursing Note
                      </Button>
                    </div>
                  </Card>
                )}

                <Card size="small" title="Nursing Log Timeline">
                  {timeline?.nursingNotes && timeline.nursingNotes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {timeline.nursingNotes.map((n) => (
                        <div key={n.id} style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <Space>
                              <Tag color="geekblue">{n.category.toUpperCase().replace('_', ' ')}</Tag>
                              {n.pain_score !== null && <Tag color="volcano">Pain: {n.pain_score}/10</Tag>}
                              {n.fluid_intake_ml && <Tag color="blue">In: {n.fluid_intake_ml}mL</Tag>}
                              {n.fluid_output_ml && <Tag color="orange">Out: {n.fluid_output_ml}mL</Tag>}
                            </Space>
                            <Text type="secondary" style={{ fontSize: '0.75rem' }}>
                              {new Date(n.recorded_at).toLocaleTimeString()} by {n.author_name}
                            </Text>
                          </div>
                          <div style={{ fontSize: '0.85rem' }}>{n.note}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Alert message="No nursing notes logged yet" type="info" showIcon />
                  )}
                </Card>
              </div>
            ),
          },
          {
            key: 'rounds',
            label: 'Doctor Daily Rounds & SOAP',
            children: (
              <div style={{ display: 'grid', gridTemplateColumns: canChartRounds ? '420px 1fr' : '1fr', gap: 16 }}>
                {canChartRounds && (
                  <Card size="small" title="Doctor Daily Ward Rounds (SOAP)">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Subjective (Patient Symptoms)</label>
                        <Input.TextArea rows={2} value={soapSubjective} onChange={(e) => setSoapSubjective(e.target.value)} placeholder="Patient reports..." />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Objective (Physical Exam / Findings)</label>
                        <Input.TextArea rows={2} value={soapObjective} onChange={(e) => setSoapObjective(e.target.value)} placeholder="Lungs clear, abdomen soft..." />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Assessment (Clinical Impression) *</label>
                        <Input.TextArea rows={2} value={soapAssessment} onChange={(e) => setSoapAssessment(e.target.value)} placeholder="Improving pneumonia..." />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Plan (Orders & Trajectory) *</label>
                        <Input.TextArea rows={2} value={soapPlan} onChange={(e) => setSoapPlan(e.target.value)} placeholder="Continue IV Ceftriaxone..." />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Diet & Precautions</label>
                        <Input value={dietOrders} onChange={(e) => setDietOrders(e.target.value)} placeholder="Diabetic soft diet, fall precaution" />
                      </div>
                      <Button
                        type="primary"
                        loading={roundsMutation.isPending}
                        disabled={!soapAssessment.trim() || !soapPlan.trim()}
                        onClick={() => roundsMutation.mutate()}
                      >
                        Sign & Record Daily Round
                      </Button>
                    </div>
                  </Card>
                )}

                <Card size="small" title="Doctor Rounds History">
                  {timeline?.progressNotes && timeline.progressNotes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {timeline.progressNotes.map((p) => (
                        <div key={p.id} style={{ padding: 12, background: '#fff', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <Tag color="purple">DOCTOR ROUNDS</Tag>
                            <Text type="secondary" style={{ fontSize: '0.75rem' }}>
                              {new Date(p.recorded_at).toLocaleString()} by Dr. {p.doctor_name}
                            </Text>
                          </div>
                          <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div><strong>Assessment:</strong> {p.assessment}</div>
                            <div><strong>Plan:</strong> {p.plan}</div>
                            {p.diet_orders && <div><strong>Diet:</strong> {p.diet_orders}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Alert message="No doctor rounds recorded yet" type="info" showIcon />
                  )}
                </Card>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Medication Administration Record (MAR)
// ----------------------------------------------------------------------------
function MarDashboard({
  admission,
  medOrders,
  marRecords,
  canPrescribe,
  canAdminister,
  onOpenNewMedOrder,
  onRefresh,
}: {
  admission: Admission;
  medOrders: InpatientMedicationOrder[];
  marRecords: MarAdministrationRecord[];
  canPrescribe: boolean;
  canAdminister: boolean;
  onOpenNewMedOrder: () => void;
  onRefresh: () => void;
}) {
  const { session } = useAuth();
  const [selectedOrderForDose, setSelectedOrderForDose] = useState<InpatientMedicationOrder | null>(null);
  const [doseStatus, setDoseStatus] = useState<'given' | 'held' | 'refused' | 'missed'>('given');
  const [batchNumber, setBatchNumber] = useState('');
  const [reasonHeld, setReasonHeld] = useState('');

  const marMutation = useMutation({
    mutationFn: () =>
      administerMarDose(session!.token, admission.id, {
        order_id: selectedOrderForDose!.id,
        scheduled_time: new Date().toISOString(),
        status: doseStatus,
        dose_given: `${selectedOrderForDose!.drug_name} ${selectedOrderForDose!.dosage}`,
        batch_number: batchNumber || undefined,
        reason_held_or_refused: reasonHeld || undefined,
      }),
    onSuccess: () => {
      setSelectedOrderForDose(null);
      setBatchNumber('');
      setReasonHeld('');
      onRefresh();
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Medication Administration Record (MAR)</Title>
          <Text type="secondary">Inpatient drug schedules, dose administration tracking, and pharmacy ward stock deduction.</Text>
        </div>
        {canPrescribe && (
          <Button type="primary" icon={<PlusOutlined />} onClick={onOpenNewMedOrder}>
            + Inpatient Medication Order
          </Button>
        )}
      </div>

      {/* Active Inpatient Medication Orders */}
      <Card size="small" title="Active Scheduled Medications">
        {medOrders.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {medOrders.map((ord) => (
              <div
                key={ord.id}
                style={{
                  padding: '10px 14px',
                  background: '#f8fafc',
                  borderRadius: 6,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Text strong style={{ fontSize: '0.95rem' }}>{ord.drug_name}</Text>
                    <Tag color="blue">{ord.dosage}</Tag>
                    <Tag color="cyan">{ord.route.toUpperCase()}</Tag>
                    <Tag color="purple">{ord.frequency}</Tag>
                    {ord.is_high_alert && <Tag color="red">HIGH ALERT</Tag>}
                    {ord.is_prn && <Tag color="gold">PRN (As Needed)</Tag>}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                    Prescribed by: Dr. {ord.prescribed_by_name}
                  </div>
                </div>

                {canAdminister && (
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckOutlined />}
                    onClick={() => setSelectedOrderForDose(ord)}
                  >
                    Administer Dose
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Alert message="No inpatient medication orders prescribed yet." type="info" showIcon />
        )}
      </Card>

      {/* Administration Log History */}
      <Card size="small" title="MAR Administration Event Log">
        {marRecords.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {marRecords.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '8px 12px',
                  background: m.status === 'given' ? '#f0fdf4' : '#fff1f2',
                  border: `1px solid ${m.status === 'given' ? '#bbf7d0' : '#fecdd3'}`,
                  borderRadius: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <Space>
                    <Tag color={m.status === 'given' ? 'success' : 'error'}>{m.status.toUpperCase()}</Tag>
                    <Text strong>{m.drug_name}</Text>
                    {m.batch_number && <Tag color="geekblue">Batch: {m.batch_number}</Tag>}
                    {m.reason_held_or_refused && <span style={{ color: '#b91c1c' }}>Reason: {m.reason_held_or_refused}</span>}
                  </Space>
                </div>
                <Text type="secondary" style={{ fontSize: '0.78rem' }}>
                  {new Date(m.scheduled_time).toLocaleString()} by {m.administered_by_name || 'Nurse'}
                </Text>
              </div>
            ))}
          </div>
        ) : (
          <Alert message="No MAR administrations recorded yet" type="info" showIcon />
        )}
      </Card>

      {/* Administer Dose Modal */}
      {selectedOrderForDose && (
        <Modal
          title={`Administer Dose: ${selectedOrderForDose.drug_name}`}
          open={Boolean(selectedOrderForDose)}
          onCancel={() => setSelectedOrderForDose(null)}
          onOk={() => marMutation.mutate()}
          confirmLoading={marMutation.isPending}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Alert
              type="info"
              message={`Order: ${selectedOrderForDose.drug_name} ${selectedOrderForDose.dosage} (${selectedOrderForDose.route.toUpperCase()})`}
            />

            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Dose Status *</label>
              <Radio.Group value={doseStatus} onChange={(e) => setDoseStatus(e.target.value)} style={{ marginTop: 4 }}>
                <Radio value="given">Given</Radio>
                <Radio value="held">Held (Clinical reason)</Radio>
                <Radio value="refused">Refused by Patient</Radio>
                <Radio value="missed">Missed</Radio>
              </Radio.Group>
            </div>

            {doseStatus === 'given' && (
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Ward Batch Number (Optional)</label>
                <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="e.g. BATCH-2026-08" />
              </div>
            )}

            {doseStatus !== 'given' && (
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Reason Held / Refused *</label>
                <Input value={reasonHeld} onChange={(e) => setReasonHeld(e.target.value)} placeholder="e.g. Patient NPO for surgery" />
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Doctor Admission Order Modal
// ----------------------------------------------------------------------------
function DoctorAdmissionOrderModal({
  open,
  onCancel,
  onSaved,
}: {
  open: boolean;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [searchText, setSearchText] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [bedTier, setBedTier] = useState<BedTier>('general');
  const [urgency, setUrgency] = useState<AdmissionUrgency>('routine');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [precautions, setPrecautions] = useState('');

  const trimmed = searchText.trim();
  const searchQuery = useQuery({
    queryKey: ['patients', 'search', trimmed],
    queryFn: () => searchPatients(session!.token, { name: trimmed }),
    enabled: Boolean(session) && trimmed.length >= 2,
  });

  const mutation = useMutation({
    mutationFn: () =>
      createAdmissionOrder(session!.token, {
        patient_id: selectedPatient!.id,
        target_bed_tier: bedTier,
        urgency,
        clinical_indication: clinicalIndication,
        special_precautions: precautions || undefined,
      }),
    onSuccess: () => {
      setSelectedPatient(null);
      setClinicalIndication('');
      setPrecautions('');
      onSaved();
    },
  });

  return (
    <Modal
      title="Create Doctor Inpatient Admission Order"
      open={open}
      onCancel={onCancel}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !selectedPatient || !clinicalIndication.trim() }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!selectedPatient ? (
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Find Patient *</label>
            <Input
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Type patient name or MRN..."
            />
            {searchQuery.data && searchQuery.data.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                {searchQuery.data.map((p) => (
                  <div
                    key={p.id}
                    style={{ padding: '6px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span><strong>{p.mrn}</strong> — {p.full_name}</span>
                    <Button size="small" type="primary" onClick={() => setSelectedPatient(p)}>Select</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <Alert
            type="info"
            message={
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Selected: <strong>{selectedPatient.mrn}</strong> — {selectedPatient.full_name}</span>
                <Button size="small" type="link" onClick={() => setSelectedPatient(null)}>Change</Button>
              </div>
            }
          />
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Target Bed Tier *</label>
            <Select value={bedTier} onChange={setBedTier} style={{ width: '100%' }}>
              <Option value="general">General Ward</Option>
              <Option value="semi_private">Semi-Private</Option>
              <Option value="private">Private Room</Option>
              <Option value="icu">Intensive Care (ICU)</Option>
              <Option value="isolation">Negative Pressure Isolation</Option>
              <Option value="maternity">Maternity Unit</Option>
              <Option value="pediatric">Pediatric Ward</Option>
            </Select>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Admission Urgency *</label>
            <Select value={urgency} onChange={setUrgency} style={{ width: '100%' }}>
              <Option value="routine">Routine</Option>
              <Option value="urgent">Urgent</Option>
              <Option value="emergency">Emergency / STAT</Option>
            </Select>
          </div>
        </div>

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Clinical Indication & Diagnosis *</label>
          <Input.TextArea
            rows={2}
            value={clinicalIndication}
            onChange={(e) => setClinicalIndication(e.target.value)}
            placeholder="e.g. Severe Community Acquired Pneumonia with hypoxia"
          />
        </div>

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Special Precautions / Isolation</label>
          <Input
            value={precautions}
            onChange={(e) => setPrecautions(e.target.value)}
            placeholder="e.g. Airborne Isolation, Strict NPO, Fall Risk"
          />
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Bed Transfer Modal
// ----------------------------------------------------------------------------
function BedTransferModal({
  open,
  admission,
  availableBeds,
  onCancel,
  onTransferred,
}: {
  open: boolean;
  admission: Admission;
  availableBeds: Bed[];
  onCancel: () => void;
  onTransferred: (updated: Admission) => void;
}) {
  const { session } = useAuth();
  const [targetBedId, setTargetBedId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      const bed = availableBeds.find((b) => b.id === targetBedId)!;
      return transferBed(session!.token, admission.id, {
        destination_ward_id: bed.ward_id || 'w1',
        destination_bed_id: bed.id,
        transfer_reason: transferReason,
      });
    },
    onSuccess: onTransferred,
  });

  return (
    <Modal
      title="Bed-to-Bed / Ward Transfer"
      open={open}
      onCancel={onCancel}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !targetBedId || !transferReason.trim() }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Alert
          type="info"
          message={`Patient: ${admission.full_name} (${admission.mrn}) — Current: ${admission.ward_name} / ${admission.bed_code}`}
        />

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Select Destination Bed *</label>
          <Select value={targetBedId} onChange={setTargetBedId} style={{ width: '100%' }} placeholder="Select an available bed...">
            {availableBeds.map((b) => (
              <Option key={b.id} value={b.id}>{b.ward_name} — {b.bed_id} ({b.tier || 'General'})</Option>
            ))}
          </Select>
        </div>

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Transfer Clinical Reason *</label>
          <Input.TextArea
            rows={2}
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
            placeholder="e.g. ICU Step-down to General Ward"
          />
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Discharge Clearance & Summary Modal
// ----------------------------------------------------------------------------
function DischargeClearanceModal({
  open,
  admission,
  clearance,
  onCancel,
  onDischarged,
}: {
  open: boolean;
  admission: Admission;
  clearance?: Awaited<ReturnType<typeof getDischargeClearance>>;
  onCancel: () => void;
  onDischarged: () => void;
}) {
  const { session } = useAuth();
  const [dischargeType, setDischargeType] = useState<DischargeType>('recovered');
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [causeOfDeath, setCauseOfDeath] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      dischargePatient(
        session!.token,
        admission.id,
        dischargeSummary,
        dischargeType,
        dischargeType === 'death'
          ? {
              time_of_death: new Date().toISOString(),
              cause_of_death: causeOfDeath,
              certified_by_doctor_id: session!.staffId,
              certified_by_doctor_name: session!.name,
            }
          : undefined
      ),
    onSuccess: onDischarged,
  });

  const hasBlockers = clearance && !clearance.can_discharge;

  return (
    <Modal
      title="Inpatient Discharge Clearance & Sign-Off"
      open={open}
      onCancel={onCancel}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !dischargeSummary.trim() || (dischargeType === 'death' && !causeOfDeath.trim()) }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Clearance Checklist */}
        {clearance && (
          <div style={{ background: hasBlockers ? '#fff1f2' : '#f0fdf4', padding: 10, borderRadius: 6, border: `1px solid ${hasBlockers ? '#fecdd3' : '#bbf7d0'}` }}>
            <Text strong style={{ color: hasBlockers ? '#b91c1c' : '#15803d' }}>
              {hasBlockers ? 'Discharge Gates Not Fully Cleared' : 'All Clinical & Financial Gates Cleared'}
            </Text>
            {hasBlockers && clearance.blocking_reasons && (
              <ul style={{ margin: '4px 0 0 0', paddingLeft: 18, fontSize: '0.8rem', color: '#991b1b' }}>
                {clearance.blocking_reasons.map((r: string, idx: number) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Discharge Outcome / Type *</label>
          <Select value={dischargeType} onChange={setDischargeType} style={{ width: '100%' }}>
            <Option value="recovered">Recovered / Cure</Option>
            <Option value="improved">Improved (Home Care)</Option>
            <Option value="referred_higher_facility">Referred to Higher Level Facility</Option>
            <Option value="transferred_internal">Internal Facility Transfer</Option>
            <Option value="against_medical_advice_ama">Left Against Medical Advice (AMA)</Option>
            <Option value="absconded">Absconded</Option>
            <Option value="death">Death / Mortuary Handover</Option>
          </Select>
        </div>

        {dischargeType === 'death' && (
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#dc2626' }}>Immediate Cause of Death *</label>
            <Input value={causeOfDeath} onChange={(e) => setCauseOfDeath(e.target.value)} placeholder="e.g. Septic shock secondary to severe pneumonia" />
          </div>
        )}

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Clinical Discharge Summary *</label>
          <Input.TextArea
            rows={3}
            value={dischargeSummary}
            onChange={(e) => setDischargeSummary(e.target.value)}
            placeholder="Summary of inpatient stay, medications on discharge, and follow-up instructions..."
          />
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: Inpatient Medication Order Modal
// ----------------------------------------------------------------------------
function InpatientMedOrderModal({
  open,
  admission,
  onCancel,
  onSaved,
}: {
  open: boolean;
  admission: Admission;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [drugName, setDrugName] = useState('');
  const [dosage, setDosage] = useState('');
  const [route, setRoute] = useState<'oral' | 'iv' | 'im' | 'sc' | 'topical' | 'inhalation' | 'rectal'>('iv');
  const [frequency, setFrequency] = useState('TID (Every 8h)');
  const [isHighAlert, setIsHighAlert] = useState(false);
  const [isPrn, setIsPrn] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      createInpatientMedOrder(session!.token, admission.id, {
        drug_name: drugName,
        dosage,
        route,
        frequency,
        is_high_alert: isHighAlert,
        is_prn: isPrn,
      }),
    onSuccess: () => {
      setDrugName('');
      setDosage('');
      onSaved();
    },
  });

  return (
    <Modal
      title="Prescribe Inpatient Medication"
      open={open}
      onCancel={onCancel}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !drugName.trim() || !dosage.trim() }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Drug Name *</label>
          <Input value={drugName} onChange={(e) => setDrugName(e.target.value)} placeholder="e.g. Ceftriaxone Sodium" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Dosage *</label>
            <Input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="e.g. 1g" />
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Route *</label>
            <Select value={route} onChange={setRoute} style={{ width: '100%' }}>
              <Option value="iv">Intravenous (IV)</Option>
              <Option value="oral">Oral (PO)</Option>
              <Option value="im">Intramuscular (IM)</Option>
              <Option value="sc">Subcutaneous (SC)</Option>
              <Option value="inhalation">Inhalation</Option>
            </Select>
          </div>
        </div>

        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Frequency *</label>
          <Select value={frequency} onChange={setFrequency} style={{ width: '100%' }}>
            <Option value="TID (Every 8h)">TID (Every 8 hours)</Option>
            <Option value="BID (Every 12h)">BID (Every 12 hours)</Option>
            <Option value="QD (Once daily)">QD (Once daily)</Option>
            <Option value="Q4H (Every 4 hours)">Q4H (Every 4 hours)</Option>
            <Option value="STAT (Immediately)">STAT (Immediate single dose)</Option>
            <Option value="PRN (As needed)">PRN (As needed)</Option>
          </Select>
        </div>

        <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
          <label style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={isHighAlert} onChange={(e) => setIsHighAlert(e.target.checked)} />
            <span style={{ color: '#dc2626', fontWeight: 600 }}>High Alert Drug (Dual Sign-Off)</span>
          </label>
          <label style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={isPrn} onChange={(e) => setIsPrn(e.target.checked)} />
            <span>PRN (As needed)</span>
          </label>
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------
// Subcomponent: SBAR Handover Modal
// ----------------------------------------------------------------------------
function SbarHandoverModal({
  open,
  wardId,
  onCancel,
  onSaved,
}: {
  open: boolean;
  wardId: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [shiftType, setShiftType] = useState<'morning' | 'afternoon' | 'night'>('morning');
  const [situation, setSituation] = useState('');
  const [background, setBackground] = useState('');
  const [assessment, setAssessment] = useState('');
  const [recommendation, setRecommendation] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      createSbarHandover(session!.token, {
        ward_id: wardId,
        shift_date: new Date().toISOString().split('T')[0],
        shift_type: shiftType,
        situation,
        background,
        assessment,
        recommendation,
      }),
    onSuccess: () => {
      setSituation('');
      setBackground('');
      setAssessment('');
      setRecommendation('');
      onSaved();
    },
  });

  return (
    <Modal
      title="Record SBAR Ward Shift Handover"
      open={open}
      onCancel={onCancel}
      onOk={() => mutation.mutate()}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !situation.trim() || !assessment.trim() || !recommendation.trim() }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Shift Type *</label>
          <Select value={shiftType} onChange={setShiftType} style={{ width: '100%' }}>
            <Option value="morning">Morning Shift</Option>
            <Option value="afternoon">Afternoon Shift</Option>
            <Option value="night">Night Shift</Option>
          </Select>
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Situation (Current ward status) *</label>
          <Input.TextArea rows={2} value={situation} onChange={(e) => setSituation(e.target.value)} placeholder="Ward census, high acuity patients..." />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Background (Recent changes)</label>
          <Input.TextArea rows={2} value={background} onChange={(e) => setBackground(e.target.value)} placeholder="Admissions, surgeries performed today..." />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Assessment (Critical alerts / vitals) *</label>
          <Input.TextArea rows={2} value={assessment} onChange={(e) => setAssessment(e.target.value)} placeholder="Patients requiring close monitoring..." />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Recommendation (Tasks for incoming shift) *</label>
          <Input.TextArea rows={2} value={recommendation} onChange={(e) => setRecommendation(e.target.value)} placeholder="Pending lab results, repeat NEWS2 at 22:00..." />
        </div>
      </div>
    </Modal>
  );
}
