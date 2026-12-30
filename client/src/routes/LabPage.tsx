import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Typography,
  Tabs,
  Badge,
  Tag,
  Modal,
  Select,
  InputNumber,
  Alert,
  Tooltip,
  Divider,
} from 'antd';
import {
  ExperimentOutlined,
  CheckCircleOutlined,
  AlertOutlined,
  DashboardOutlined,
  BugOutlined,
  ToolOutlined,
  CloudUploadOutlined,
  BarcodeOutlined,
  LockOutlined,
  UnlockOutlined,
  ThunderboltOutlined,
  CalculatorOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import {
  LAB_TEST_CATALOG,
  LAB_TAT_TARGETS,
  calculateEgfr,
  calculateAnionGap,
  calculateAgRatio,
  calculateLdl,
  type InstrumentStatus,
  type SpecimenChainEvent,
  type CultureStage,
  type AstSusceptibility,
} from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import {
  listLabOrders,
  createLabOrder,
  claimLabOrder,
  unclaimLabOrder,
  collectSample,
  enterResult,
  verifyResult,
  rejectSample,
  type LabOrder,
} from '../api/labOrders';
import {
  listInstruments,
  updateInstrumentStatus,
  listTestMappings,
  listQcMaterials,
  listQcRuns,
  recordQcRun,
  signOffQcViolation,
  getSpecimen,
  logSpecimenEvent,
  updateSpecimenStorage,
  getMicrobiologyCulture,
  saveMicrobiologyCulture,
  listMaintenanceLogs,
  logMaintenanceTask,
  ingestInterfaceMessage,
  type ExtendedInstrument,
} from '../api/labInstruments';
import { getQueue } from '../api/opdVisits';
import { ApiError } from '../lib/api';

const { Text, Title, Paragraph } = Typography;
const { Option } = Select;

export function LabPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('worklists');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [benchFilter, setBenchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [qcSignOffModalOpen, setQcSignOffModalOpen] = useState<string | null>(null);
  const [qcCorrectiveAction, setQcCorrectiveAction] = useState('');
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);
  const [cultureModalOpen, setCultureModalOpen] = useState(false);
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);
  const [interfaceModalOpen, setInterfaceModalOpen] = useState(false);

  // Queries
  const ordersQuery = useQuery({
    queryKey: ['lab-orders'],
    queryFn: () => listLabOrders(session!.token),
    enabled: Boolean(session),
    refetchInterval: 10_000,
  });

  const instrumentsQuery = useQuery({
    queryKey: ['lab-instruments'],
    queryFn: () => listInstruments(session!.token),
    enabled: Boolean(session),
    refetchInterval: 15_000,
  });

  const mappingsQuery = useQuery({
    queryKey: ['lab-mappings'],
    queryFn: () => listTestMappings(session!.token),
    enabled: Boolean(session),
  });

  const qcMaterialsQuery = useQuery({
    queryKey: ['lab-qc-materials'],
    queryFn: () => listQcMaterials(session!.token),
    enabled: Boolean(session),
  });

  const qcRunsQuery = useQuery({
    queryKey: ['lab-qc-runs'],
    queryFn: () => listQcRuns(session!.token),
    enabled: Boolean(session),
    refetchInterval: 10_000,
  });

  const maintenanceQuery = useQuery({
    queryKey: ['lab-maintenance'],
    queryFn: () => listMaintenanceLogs(session!.token),
    enabled: Boolean(session),
  });

  const visitsQuery = useQuery({
    queryKey: ['opd-visits', 'queue', 'for-lab'],
    queryFn: () => getQueue(session!.token),
    enabled: Boolean(session),
  });

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['lab-orders'] });
    void queryClient.invalidateQueries({ queryKey: ['lab-instruments'] });
    void queryClient.invalidateQueries({ queryKey: ['lab-qc-runs'] });
    void queryClient.invalidateQueries({ queryKey: ['lab-maintenance'] });
  }

  const orders = ordersQuery.data ?? [];
  const instruments = instrumentsQuery.data ?? [];
  const mappings = mappingsQuery.data ?? [];
  const qcMaterials = qcMaterialsQuery.data ?? [];
  const qcRuns = qcRunsQuery.data ?? [];
  const maintenanceLogs = maintenanceQuery.data ?? [];

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

  // Filtered orders
  const filteredOrders = orders.filter((order) => {
    if (statusFilter !== 'all' && order.status !== statusFilter) return false;
    if (benchFilter !== 'all') {
      const mapping = mappings.find((m) => m.test_type === order.test_type);
      const inst = instruments.find((i) => i.id === order.instrument_id || (mapping && i.id === mapping.instrument_id));
      if (inst && inst.department !== benchFilter) return false;
    }
    return true;
  });

  // Calculate TAT countdown
  function getTatBadge(order: LabOrder) {
    const target = LAB_TAT_TARGETS[order.priority || 'routine'];
    const createdMs = new Date(order.created_at).getTime();
    const elapsedMinutes = Math.floor((Date.now() - createdMs) / 60000);
    const minutesRemaining = target.target_minutes - elapsedMinutes;

    if (order.status === 'resulted' || order.status === 'verified' || order.status === 'reviewed') {
      return <Tag color="green">Done in {elapsedMinutes}m</Tag>;
    }

    if (minutesRemaining <= 0) {
      return (
        <Tag color="error">
          <AlertOutlined /> TAT Breached ({Math.abs(minutesRemaining)}m overdue)
        </Tag>
      );
    }
    if (minutesRemaining <= target.warning_minutes) {
      return (
        <Tag color="warning">
          <ThunderboltOutlined /> {minutesRemaining}m remaining
        </Tag>
      );
    }
    return <Tag color="blue">{minutesRemaining}m left</Tag>;
  }

  // Quality Control Sign-off Mutation
  const signOffMutation = useMutation({
    mutationFn: (qcRunId: string) => signOffQcViolation(session!.token, qcRunId, qcCorrectiveAction),
    onSuccess: () => {
      setQcSignOffModalOpen(null);
      setQcCorrectiveAction('');
      invalidateAll();
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '2rem' }}>
      {/* Page Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={2} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ExperimentOutlined style={{ color: 'var(--color-primary, #0284c7)' }} /> Laboratory Information System (LIS)
          </Title>
          <Text type="secondary">
            Analyzer interfaces, instrument-specific reference ranges, Westgard quality control, and specimen custody.
          </Text>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button icon={<CloudUploadOutlined />} onClick={() => setInterfaceModalOpen(true)}>
            Interface / File Drop
          </Button>
          <Button icon={<HistoryOutlined />} onClick={() => setMaintenanceModalOpen(true)}>
            Maintenance & Logs
          </Button>
          <Button type="primary" icon={<DashboardOutlined />} onClick={() => setQcModalOpen(true)}>
            Record QC Run
          </Button>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        type="card"
        items={[
          {
            key: 'worklists',
            label: (
              <span>
                <ExperimentOutlined /> Workbench & Worklists ({filteredOrders.length})
              </span>
            ),
            children: (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '1.25rem' }}>
                {/* Left: Queue & Workbench */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {/* Filters Bar */}
                  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <Text strong>Bench:</Text>
                      <Select value={benchFilter} onChange={setBenchFilter} style={{ width: 160 }} size="small">
                        <Option value="all">All Benches</Option>
                        <Option value="hematology">Hematology</Option>
                        <Option value="biochemistry">Biochemistry</Option>
                        <Option value="microbiology">Microbiology</Option>
                        <Option value="poc">Point-of-Care (POC)</Option>
                        <Option value="manual_bench">Manual Bench</Option>
                      </Select>

                      <Text strong style={{ marginLeft: 8 }}>Status:</Text>
                      <Select value={statusFilter} onChange={setStatusFilter} style={{ width: 170 }} size="small">
                        <Option value="all">All Statuses</Option>
                        <Option value="ordered">Ordered (Need Sample)</Option>
                        <Option value="sample_collected">Sample in Lab</Option>
                        <Option value="resulted">Resulted (Need Verify)</Option>
                        <Option value="verified">Verified / Released</Option>
                        <Option value="reviewed">Reviewed by Doctor</Option>
                      </Select>
                    </div>

                    <OrderEntryModal onCreated={invalidateAll} eligibleVisits={visitsQuery.data ?? []} />
                  </div>

                  {/* Order List Table / Cards */}
                  <div className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <Title level={4} style={{ margin: 0 }}>Active Test Worklist</Title>
                      <Text type="secondary">{filteredOrders.length} test order(s) listed</Text>
                    </div>

                    {filteredOrders.length === 0 ? (
                      <div style={{ padding: '32px 0', textAlign: 'center' }}>
                        <Text type="secondary">No test orders matching current bench or status filter.</Text>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {filteredOrders.map((order) => {
                          const isSelected = order.id === selectedOrderId;
                          return (
                            <div
                              key={order.id}
                              onClick={() => setSelectedOrderId(order.id)}
                              style={{
                                padding: '12px 16px',
                                background: isSelected ? '#f0f9ff' : '#ffffff',
                                border: `1px solid ${isSelected ? '#0284c7' : '#e2e8f0'}`,
                                borderRadius: 8,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <Text strong style={{ fontSize: '0.95rem' }}>
                                    {order.order_id}
                                  </Text>
                                  <Tag color={order.priority === 'stat' ? 'error' : order.priority === 'urgent' ? 'warning' : 'default'}>
                                    {order.priority?.toUpperCase()}
                                  </Tag>
                                  <Text style={{ fontWeight: 600 }}>{order.test_type}</Text>
                                  {order.instrument_name && (
                                    <Tag color="cyan">
                                      <ToolOutlined /> {order.instrument_name}
                                    </Tag>
                                  )}
                                  {order.claimed_by && (
                                    <Tag color="purple">
                                      <LockOutlined /> Claimed
                                    </Tag>
                                  )}
                                </div>
                                <div style={{ display: 'flex', gap: 12, fontSize: '0.82rem', color: '#64748b' }}>
                                  <span>MRN: <strong>{order.mrn}</strong></span>
                                  <span>Patient: <strong>{order.full_name}</strong></span>
                                  <span>Ordered: {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                {getTatBadge(order)}
                                <StatusBadge status={order.status} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Selected Order Action Panel */}
                <div>
                  {selectedOrder ? (
                    <OrderActionWorkbench
                      order={selectedOrder}
                      instruments={instruments}
                      mappings={mappings}
                      onUpdated={invalidateAll}
                      onOpenSpecimen={() => setSpecimenModalOpen(true)}
                      onOpenMicrobiology={() => setCultureModalOpen(true)}
                    />
                  ) : (
                    <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
                      <ExperimentOutlined style={{ fontSize: 36, color: '#94a3b8', marginBottom: 12 }} />
                      <Title level={4} style={{ margin: 0 }}>Select a Test Order</Title>
                      <Text type="secondary">Click an order from the worklist to collect samples, enter results, verify, or review QC.</Text>
                    </div>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'instruments',
            label: (
              <span>
                <ToolOutlined /> Instrument Master & Bench Load ({instruments.length})
              </span>
            ),
            children: (
              <InstrumentsMasterPanel
                instruments={instruments}
                mappings={mappings}
                onStatusUpdated={invalidateAll}
              />
            ),
          },
          {
            key: 'qc',
            label: (
              <span>
                <DashboardOutlined /> Quality Control & Westgard ({qcRuns.length})
              </span>
            ),
            children: (
              <QcWestgardPanel
                qcMaterials={qcMaterials}
                qcRuns={qcRuns}
                onOpenNewQc={() => setQcModalOpen(true)}
                onSignOff={(id) => setQcSignOffModalOpen(id)}
              />
            ),
          },
        ]}
      />

      {/* Record QC Modal */}
      <RecordQcModal
        open={qcModalOpen}
        onClose={() => setQcModalOpen(false)}
        qcMaterials={qcMaterials}
        onSaved={invalidateAll}
      />

      {/* QC Sign-off Modal */}
      <Modal
        title="Sign Off QC Violation / Corrective Action"
        open={Boolean(qcSignOffModalOpen)}
        onCancel={() => {
          setQcSignOffModalOpen(null);
          setQcCorrectiveAction('');
        }}
        onOk={() => {
          if (qcSignOffModalOpen && qcCorrectiveAction.trim()) {
            signOffMutation.mutate(qcSignOffModalOpen);
          }
        }}
        confirmLoading={signOffMutation.isPending}
        okText="Sign Off & Unblock Release"
      >
        <Paragraph type="secondary">
          Enter documented corrective action (e.g. recalibration, new reagent lot, maintenance check). Signing off allows blocked test results on this analyzer to be verified and released.
        </Paragraph>
        <Input.TextArea
          rows={3}
          value={qcCorrectiveAction}
          onChange={(e) => setQcCorrectiveAction(e.target.value)}
          placeholder="e.g. Reconstituted fresh control lot, cleaned flow cell, rerun within 1 SD."
        />
      </Modal>

      {/* Specimen Custody Modal */}
      {selectedOrder && (
        <SpecimenTrackingModal
          open={specimenModalOpen}
          onClose={() => setSpecimenModalOpen(false)}
          order={selectedOrder}
          onSaved={invalidateAll}
        />
      )}

      {/* Microbiology Culture Modal */}
      {selectedOrder && (
        <MicrobiologyCultureModal
          open={cultureModalOpen}
          onClose={() => setCultureModalOpen(false)}
          order={selectedOrder}
          onSaved={invalidateAll}
        />
      )}

      {/* Maintenance Logs Modal */}
      <MaintenanceLogsModal
        open={maintenanceModalOpen}
        onClose={() => setMaintenanceModalOpen(false)}
        logs={maintenanceLogs}
        instruments={instruments}
        onSaved={invalidateAll}
      />

      {/* Interface Ingest Modal */}
      <InterfaceIngestModal
        open={interfaceModalOpen}
        onClose={() => setInterfaceModalOpen(false)}
        instruments={instruments}
        onIngested={invalidateAll}
      />
    </div>
  );
}

// -------------------------------------------------------------
// Sub-Components
// -------------------------------------------------------------

function OrderActionWorkbench({
  order,
  instruments,
  mappings,
  onUpdated,
  onOpenSpecimen,
  onOpenMicrobiology,
}: {
  order: LabOrder;
  instruments: ExtendedInstrument[];
  mappings: Awaited<ReturnType<typeof listTestMappings>>;
  onUpdated: () => void;
  onOpenSpecimen: () => void;
  onOpenMicrobiology: () => void;
}) {
  const { session, permissions } = useAuth();
  const [result, setResult] = useState(order.result || '');
  const [flagged, setFlagged] = useState(order.flagged || false);
  const [selectedInstrumentId, setSelectedInstrumentId] = useState(order.instrument_id || '');
  const [dilutionFactor, setDilutionFactor] = useState(order.dilution_factor || 1.0);
  const [isRerun, setIsRerun] = useState(order.is_rerun || false);
  const [analyzerFlags, setAnalyzerFlags] = useState(order.analyzer_flags || '');
  const [calculatedFormula, setCalculatedFormula] = useState(order.calculated_formula || '');
  const [error, setError] = useState<string | null>(null);

  const isClaimedByMe = order.claimed_by === session?.staffId;
  const isClaimedByOther = order.claimed_by && !isClaimedByMe;

  // Find mapping & ref range
  const testMapping = mappings.find(
    (m) => m.test_type === order.test_type && (!selectedInstrumentId || m.instrument_id === selectedInstrumentId),
  );

  const claimMutation = useMutation({
    mutationFn: () => claimLabOrder(session!.token, order.id),
    onSuccess: onUpdated,
  });

  const unclaimMutation = useMutation({
    mutationFn: () => unclaimLabOrder(session!.token, order.id),
    onSuccess: onUpdated,
  });

  const collectMutation = useMutation({
    mutationFn: () => collectSample(session!.token, order.id),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to collect sample'),
  });

  const enterResultMutation = useMutation({
    mutationFn: () =>
      enterResult(session!.token, order.id, {
        result,
        flagged,
        instrument_id: selectedInstrumentId || undefined,
        method_name: testMapping?.method_name || undefined,
        dilution_factor: dilutionFactor,
        is_rerun: isRerun,
        analyzer_flags: analyzerFlags || undefined,
        calculated_formula: calculatedFormula || undefined,
      }),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to save result'),
  });

  const verifyMutation = useMutation({
    mutationFn: () => verifyResult(session!.token, order.id),
    onSuccess: onUpdated,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to verify result'),
  });

  function handleCalculateEgfr() {
    const creat = parseFloat(result);
    if (!isNaN(creat)) {
      const isFemale = order.gender === 'female' || order.gender === 'F';
      const egfr = calculateEgfr(creat, 45, isFemale);
      setCalculatedFormula(`eGFR (CKD-EPI): ${egfr} mL/min/1.73m²`);
    }
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>{order.order_id}</Title>
          <Text strong style={{ fontSize: '1.05rem', color: '#0284c7' }}>{order.test_type}</Text>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div style={{ fontSize: '0.85rem', color: '#475569', background: '#f8fafc', padding: 8, borderRadius: 6 }}>
        <div><strong>Patient:</strong> {order.full_name} ({order.mrn})</div>
        {order.reason && <div><strong>Clinical Indication:</strong> {order.reason}</div>}
      </div>

      {/* Claim Lock Toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {order.claimed_by ? (
          <Tag color="purple" icon={<LockOutlined />}>
            Claimed by {isClaimedByMe ? 'You' : order.claimed_by}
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
            Claim Workitem
          </Button>
        )}
      </div>

      <Divider style={{ margin: '4px 0' }} />

      {/* Step 1: Collect Sample */}
      {order.status === 'ordered' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Text strong>Step 1: Phlebotomy / Specimen Receipt</Text>
          <Button
            type="primary"
            size="large"
            icon={<BarcodeOutlined />}
            onClick={() => collectMutation.mutate()}
            loading={collectMutation.isPending}
          >
            Mark Sample Collected in Lab
          </Button>
        </div>
      )}

      {/* Step 2: Result Entry */}
      {(order.status === 'sample_collected' || order.status === 'resulted') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong>Instrument & Method</Text>
            <Button size="small" type="link" onClick={onOpenSpecimen}>
              <BarcodeOutlined /> Specimen Custody
            </Button>
          </div>

          <Select
            value={selectedInstrumentId || undefined}
            placeholder="Select Testing Analyzer / Bench"
            onChange={setSelectedInstrumentId}
            style={{ width: '100%' }}
          >
            {instruments.map((inst) => (
              <Option key={inst.id} value={inst.id} disabled={inst.status === 'out_of_service'}>
                {inst.name} ({inst.status})
              </Option>
            ))}
          </Select>

          {testMapping && (
            <div style={{ fontSize: '0.8rem', color: '#64748b', background: '#f1f5f9', padding: '6px 10px', borderRadius: 4 }}>
              <div><strong>Method:</strong> {testMapping.method_name}</div>
              <div><strong>Reference Range:</strong> {testMapping.ref_range_low !== null ? `${testMapping.ref_range_low} - ${testMapping.ref_range_high} ${testMapping.units}` : testMapping.ref_range_text}</div>
              {testMapping.critical_high && (
                <div style={{ color: '#dc2626' }}><strong>Critical Alert Limits:</strong> &lt; {testMapping.critical_low} or &gt; {testMapping.critical_high} {testMapping.units}</div>
              )}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Result Value</label>
            <Input
              value={result}
              onChange={(e) => setResult(e.target.value)}
              placeholder="e.g. 13.8 or Positive"
              size="middle"
            />
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: '0.85rem' }}>
              <input type="checkbox" checked={flagged} onChange={(e) => setFlagged(e.target.checked)} />
              <strong style={{ color: '#dc2626' }}>Critical Value</strong>
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: '0.85rem' }}>
              <input type="checkbox" checked={isRerun} onChange={(e) => setIsRerun(e.target.checked)} />
              Rerun Sample
            </label>

            {order.test_type === 'CREATININE' && (
              <Button size="small" icon={<CalculatorOutlined />} onClick={handleCalculateEgfr}>
                Calc eGFR
              </Button>
            )}

            {order.test_type === 'SPUTUM-AFB' || order.test_type.includes('CULTURE') ? (
              <Button size="small" icon={<BugOutlined />} onClick={onOpenMicrobiology}>
                AST Panel
              </Button>
            ) : null}
          </div>

          {calculatedFormula && (
            <Tag color="cyan">{calculatedFormula}</Tag>
          )}

          {error && <Alert message={error} type="error" showIcon />}

          <Button
            type="primary"
            onClick={() => enterResultMutation.mutate()}
            loading={enterResultMutation.isPending}
            disabled={!result.trim()}
          >
            Save Result & Run Auto-Verification
          </Button>
        </div>
      )}

      {/* Step 3: Maker-Checker Verification */}
      {order.status === 'resulted' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
          <Divider style={{ margin: '4px 0' }} />
          <Text strong>Maker-Checker Verification</Text>
          <Paragraph type="secondary" style={{ fontSize: '0.82rem', margin: 0 }}>
            Result recorded: <strong>{order.result}</strong>. A secondary lab technician or supervisor must verify and release.
          </Paragraph>
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => verifyMutation.mutate()}
            loading={verifyMutation.isPending}
            style={{ background: '#059669', borderColor: '#059669' }}
          >
            Verify & Release to Doctor
          </Button>
        </div>
      )}

      {/* Verified / Auto-Verified Badge */}
      {(order.status === 'verified' || order.status === 'reviewed') && (
        <div style={{ background: '#ecfdf5', border: '1px solid #10b981', padding: '10px 14px', borderRadius: 6 }}>
          <div style={{ color: '#047857', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircleOutlined /> Result Verified & Released
          </div>
          <div style={{ fontSize: '0.9rem', marginTop: 4 }}>
            Value: <strong>{order.result}</strong> {order.flagged && <Tag color="error">Critical</Tag>}
          </div>
          {order.is_auto_verified && <Tag color="blue" style={{ marginTop: 6 }}>Auto-Verified via QC Rules</Tag>}
          {order.delta_flag && <Tag color="orange" style={{ marginTop: 6 }}>{order.delta_flag}</Tag>}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Instruments Master Panel
// -------------------------------------------------------------

function InstrumentsMasterPanel({
  instruments,
  mappings,
  onStatusUpdated,
}: {
  instruments: ExtendedInstrument[];
  mappings: Awaited<ReturnType<typeof listTestMappings>>;
  onStatusUpdated: () => void;
}) {
  const { session } = useAuth();

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: InstrumentStatus }) =>
      updateInstrumentStatus(session!.token, id, status),
    onSuccess: onStatusUpdated,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1.25rem' }}>
        {instruments.map((inst) => {
          const isOutOfService = inst.status === 'out_of_service';
          const isMaintenance = inst.status === 'maintenance';

          return (
            <div
              key={inst.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                borderTop: `4px solid ${isOutOfService ? '#ef4444' : isMaintenance ? '#f59e0b' : '#10b981'}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <Title level={4} style={{ margin: 0 }}>{inst.name}</Title>
                  <Text type="secondary" style={{ fontSize: '0.82rem' }}>
                    {inst.make} {inst.model} ({inst.serial_number})
                  </Text>
                </div>
                <Tag color={isOutOfService ? 'error' : isMaintenance ? 'warning' : 'success'}>
                  {inst.status.toUpperCase()}
                </Tag>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Tag color="geekblue">{inst.department.toUpperCase()}</Tag>
                <Tag color="purple">{inst.connectivity_type}</Tag>
                <Tag color="cyan">{inst.protocol.toUpperCase()}</Tag>
                <Tag color="blue">{inst.capacity_tests_per_hour} tests/hr</Tag>
              </div>

              <div style={{ fontSize: '0.85rem', color: '#475569', background: '#f8fafc', padding: 8, borderRadius: 6 }}>
                <div><strong>Location:</strong> {inst.bench_location}</div>
                {inst.ip_address && <div><strong>IP / Port:</strong> {inst.ip_address}:{inst.port}</div>}
                {inst.vendor_contact && <div><strong>Vendor Support:</strong> {inst.vendor_contact}</div>}
              </div>

              {/* On-Board Reagents */}
              <div>
                <Text strong style={{ fontSize: '0.85rem' }}>On-Board Reagent Lots (FEFO):</Text>
                {inst.active_reagents && inst.active_reagents.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                    {inst.active_reagents.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          fontSize: '0.78rem',
                          background: '#ffffff',
                          padding: '4px 8px',
                          border: '1px solid #e2e8f0',
                          borderRadius: 4,
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>{r.reagent_name} (Lot: {r.lot_number})</span>
                        <strong>{r.tests_remaining} tests left</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Text type="secondary" style={{ fontSize: '0.8rem', display: 'block' }}>No on-board reagent tracking configured</Text>
                )}
              </div>

              {/* Status Actions */}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 8 }}>
                {inst.status !== 'active' && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => statusMutation.mutate({ id: inst.id, status: 'active' })}
                    loading={statusMutation.isPending}
                  >
                    Set Active
                  </Button>
                )}
                {inst.status !== 'maintenance' && (
                  <Button
                    size="small"
                    onClick={() => statusMutation.mutate({ id: inst.id, status: 'maintenance' })}
                    loading={statusMutation.isPending}
                  >
                    Maintenance
                  </Button>
                )}
                {inst.status !== 'out_of_service' && (
                  <Button
                    size="small"
                    danger
                    onClick={() => statusMutation.mutate({ id: inst.id, status: 'out_of_service' })}
                    loading={statusMutation.isPending}
                  >
                    Out of Service
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// Quality Control & Westgard Panel
// -------------------------------------------------------------

function QcWestgardPanel({
  qcMaterials,
  qcRuns,
  onOpenNewQc,
  onSignOff,
}: {
  qcMaterials: Awaited<ReturnType<typeof listQcMaterials>>;
  qcRuns: Awaited<ReturnType<typeof listQcRuns>>;
  onOpenNewQc: () => void;
  onSignOff: (id: string) => void;
}) {
  const rejectedRuns = qcRuns.filter((r) => r.status === 'rejected' && !r.verified_by);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Alert Banner for Blocked Tests */}
      {rejectedRuns.length > 0 && (
        <Alert
          message="QC Failure Alert — Results Blocked"
          description={`${rejectedRuns.length} QC violation(s) currently active. Results for these tests on corresponding analyzers are blocked from release until a Senior Lab Tech or Admin signs off on corrective action.`}
          type="error"
          showIcon
        />
      )}

      {/* QC Runs Table */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>Quality Control Runs & Westgard Multirule Evaluation</Title>
            <Text type="secondary">Automated 1-2s warning, 1-3s reject, 2-2s reject, and R-4s evaluation</Text>
          </div>
          <Button type="primary" icon={<DashboardOutlined />} onClick={onOpenNewQc}>
            Record New QC Point
          </Button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '10px 12px' }}>Timestamp</th>
                <th style={{ padding: '10px 12px' }}>Instrument</th>
                <th style={{ padding: '10px 12px' }}>Test</th>
                <th style={{ padding: '10px 12px' }}>Control Lot & Level</th>
                <th style={{ padding: '10px 12px' }}>Observed</th>
                <th style={{ padding: '10px 12px' }}>Target (Mean ± SD)</th>
                <th style={{ padding: '10px 12px' }}>Z-Score</th>
                <th style={{ padding: '10px 12px' }}>Westgard Rule</th>
                <th style={{ padding: '10px 12px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {qcRuns.map((run) => {
                const isReject = run.status === 'rejected';
                const isWarning = run.status === 'warning';

                return (
                  <tr key={run.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px' }}>
                      {new Date(run.run_timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 600 }}>{run.instrument_name}</td>
                    <td style={{ padding: '10px 12px' }}><Tag color="blue">{run.test_type}</Tag></td>
                    <td style={{ padding: '10px 12px' }}>{run.control_name}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700 }}>{run.observed_value}</td>
                    <td style={{ padding: '10px 12px', color: '#64748b' }}>{run.target_mean} ± {run.target_sd}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <Tag color={Math.abs(run.z_score) > 2 ? (isReject ? 'error' : 'warning') : 'success'}>
                        {run.z_score > 0 ? `+${run.z_score}` : run.z_score} SD
                      </Tag>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {run.violated_rule ? (
                        <Tag color={isReject ? 'error' : 'warning'}>Rule {run.violated_rule}</Tag>
                      ) : (
                        <Tag color="success">Passed</Tag>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {isReject && !run.verified_by ? (
                        <Button size="small" type="primary" danger onClick={() => onSignOff(run.id)}>
                          Sign Off
                        </Button>
                      ) : run.corrective_action ? (
                        <Tooltip title={run.corrective_action}>
                          <Tag color="cyan">Action Recorded</Tag>
                        </Tooltip>
                      ) : (
                        <Text type="secondary">—</Text>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// Modals: Order Entry, Record QC, Specimen Tracking, Micro, Maint, Interface
// -------------------------------------------------------------

function OrderEntryModal({ onCreated, eligibleVisits }: { onCreated: () => void; eligibleVisits: Awaited<ReturnType<typeof getQueue>> }) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [visitId, setVisitId] = useState('');
  const [testType, setTestType] = useState('');
  const [priority, setPriority] = useState<'routine' | 'urgent' | 'stat'>('routine');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: () =>
      createLabOrder(session!.token, {
        visit_id: visitId,
        test_type: testType,
        priority,
        reason,
      }),
    onSuccess: () => {
      setOpen(false);
      setVisitId('');
      setTestType('');
      setReason('');
      onCreated();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to order test'),
  });

  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
        + Order Test
      </Button>

      <Modal
        title="Order Laboratory Test"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => {
          if (!visitId || !testType.trim()) {
            setError('Please select a visit and test type');
            return;
          }
          createMutation.mutate();
        }}
        confirmLoading={createMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Visit</label>
            <Select value={visitId || undefined} placeholder="Select Visit / Patient" onChange={setVisitId} style={{ width: '100%' }}>
              {eligibleVisits.map((v) => (
                <Option key={v.id} value={v.id}>
                  {v.mrn} — {v.full_name} ({v.visit_id})
                </Option>
              ))}
            </Select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Test Type</label>
            <Select value={testType || undefined} placeholder="Select Test" onChange={setTestType} style={{ width: '100%' }}>
              {LAB_TEST_CATALOG.map((t) => (
                <Option key={t.test_type} value={t.test_type}>
                  {t.name} ({t.test_type})
                </Option>
              ))}
            </Select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Priority</label>
            <Select value={priority} onChange={setPriority} style={{ width: '100%' }}>
              <Option value="routine">Routine (180m TAT)</Option>
              <Option value="urgent">Urgent (60m TAT)</Option>
              <Option value="stat">STAT / Emergency (30m TAT)</Option>
            </Select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Clinical Indication</label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Fever workup, preoperative check" />
          </div>

          {error && <Alert message={error} type="error" showIcon />}
        </div>
      </Modal>
    </>
  );
}

function RecordQcModal({
  open,
  onClose,
  qcMaterials,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  qcMaterials: Awaited<ReturnType<typeof listQcMaterials>>;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [qcMaterialId, setQcMaterialId] = useState('');
  const [observedValue, setObservedValue] = useState<number | null>(null);
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      recordQcRun(session!.token, {
        qc_material_id: qcMaterialId,
        observed_value: observedValue!,
        corrective_action: correctiveAction || undefined,
      }),
    onSuccess: () => {
      onClose();
      setQcMaterialId('');
      setObservedValue(null);
      setCorrectiveAction('');
      onSaved();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to record QC run'),
  });

  const selectedMaterial = qcMaterials.find((m) => m.id === qcMaterialId);

  return (
    <Modal
      title="Record Analyzer Quality Control (QC) Run"
      open={open}
      onCancel={onClose}
      onOk={() => {
        if (!qcMaterialId || observedValue === null) {
          setError('Select QC material and enter observed value');
          return;
        }
        mutation.mutate();
      }}
      confirmLoading={mutation.isPending}
      okText="Evaluate & Record QC"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Control Material Lot</label>
          <Select value={qcMaterialId || undefined} placeholder="Select QC Material Lot" onChange={setQcMaterialId} style={{ width: '100%' }}>
            {qcMaterials.map((m) => (
              <Option key={m.id} value={m.id}>
                {m.control_name} ({m.test_type} on {m.instrument_name})
              </Option>
            ))}
          </Select>
        </div>

        {selectedMaterial && (
          <div style={{ fontSize: '0.85rem', color: '#475569', background: '#f8fafc', padding: '8px 12px', borderRadius: 6 }}>
            <div><strong>Target Mean:</strong> {selectedMaterial.target_mean}</div>
            <div><strong>Target SD:</strong> {selectedMaterial.target_sd}</div>
            <div><strong>Lot Expiry:</strong> {selectedMaterial.expiry_date}</div>
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Observed QC Value</label>
          <InputNumber
            value={observedValue}
            onChange={setObservedValue}
            style={{ width: '100%' }}
            placeholder="e.g. 14.1"
          />
        </div>

        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}

function SpecimenTrackingModal({
  open,
  onClose,
  order,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  order: LabOrder;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [rackId, setRackId] = useState('RACK-HEM-01');
  const [rackPos, setRackPos] = useState('A-12');
  const [storageLoc, setStorageLoc] = useState('Central Lab Cold Room (-20C)');

  const storageMutation = useMutation({
    mutationFn: () =>
      updateSpecimenStorage(session!.token, order.id, {
        rack_id: rackId,
        rack_position: rackPos,
        storage_location: storageLoc,
      }),
    onSuccess: () => {
      onClose();
      onSaved();
    },
  });

  return (
    <Modal
      title={`Specimen Chain of Custody & Storage — ${order.order_id}`}
      open={open}
      onCancel={onClose}
      onOk={() => storageMutation.mutate()}
      confirmLoading={storageMutation.isPending}
      okText="Save Storage Location"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <Paragraph type="secondary">
          Track physical specimen tube barcode, rack retention position, and storage refrigerator for reruns or add-on tests.
        </Paragraph>

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Storage Location</label>
          <Input value={storageLoc} onChange={(e) => setStorageLoc(e.target.value)} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Rack ID</label>
            <Input value={rackId} onChange={(e) => setRackId(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Position / Well</label>
            <Input value={rackPos} onChange={(e) => setRackPos(e.target.value)} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function MicrobiologyCultureModal({
  open,
  onClose,
  order,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  order: LabOrder;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [stage, setStage] = useState<CultureStage>('growth_observed');
  const [organism, setOrganism] = useState('Escherichia coli');
  const [colonyCount, setColonyCount] = useState('> 100,000 CFU/mL');
  const [sensitivities, setSensitivities] = useState<Array<{ antibiotic: string; mic_value?: string; susceptibility: AstSusceptibility }>>([
    { antibiotic: 'Ciprofloxacin', mic_value: '<= 0.25', susceptibility: 'S' },
    { antibiotic: 'Amoxicillin/Clavulanate', mic_value: '8.0', susceptibility: 'I' },
    { antibiotic: 'Ampicillin', mic_value: '>= 32.0', susceptibility: 'R' },
  ]);

  const saveMutation = useMutation({
    mutationFn: () =>
      saveMicrobiologyCulture(session!.token, order.id, {
        stage,
        organism_identified: organism,
        colony_count: colonyCount,
        sensitivities,
      }),
    onSuccess: () => {
      onClose();
      onSaved();
    },
  });

  return (
    <Modal
      title={`Microbiology & Antibiotic Susceptibility Testing (AST) — ${order.order_id}`}
      open={open}
      onCancel={onClose}
      onOk={() => saveMutation.mutate()}
      confirmLoading={saveMutation.isPending}
      width={600}
      okText="Save Culture & AST Panel"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Culture Stage</label>
          <Select value={stage} onChange={setStage} style={{ width: '100%' }}>
            <Option value="specimen_planted">Specimen Planted / Incubation</Option>
            <Option value="growth_observed">Growth Observed</Option>
            <Option value="organism_isolated">Organism Isolated</Option>
            <Option value="ast_completed">AST Sensitivity Completed</Option>
            <Option value="final_reported">Final Report Released</Option>
          </Select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Organism Identified</label>
            <Input value={organism} onChange={(e) => setOrganism(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Colony Count</label>
            <Input value={colonyCount} onChange={(e) => setColonyCount(e.target.value)} />
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: 4 }}>Antibiotic Sensitivity Panel</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sensitivities.map((s, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Input value={s.antibiotic} style={{ flex: 2 }} disabled />
                <Input value={s.mic_value} style={{ flex: 1 }} placeholder="MIC" disabled />
                <Tag color={s.susceptibility === 'S' ? 'success' : s.susceptibility === 'I' ? 'warning' : 'error'}>
                  {s.susceptibility === 'S' ? 'Sensitive (S)' : s.susceptibility === 'I' ? 'Intermediate (I)' : 'Resistant (R)'}
                </Tag>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function MaintenanceLogsModal({
  open,
  onClose,
  logs,
  instruments,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  logs: Awaited<ReturnType<typeof listMaintenanceLogs>>;
  instruments: Awaited<ReturnType<typeof listInstruments>>;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [instId, setInstId] = useState(instruments[0]?.id || '');
  const [taskType, setTaskType] = useState<'daily' | 'weekly' | 'monthly' | 'calibration' | 'breakdown'>('daily');
  const [taskName, setTaskName] = useState('Daily Flow Cell & Background Optical Check');
  const [status, setStatus] = useState<'passed' | 'failed' | 'in_progress'>('passed');

  const logMutation = useMutation({
    mutationFn: () =>
      logMaintenanceTask(session!.token, {
        instrument_id: instId,
        task_type: taskType,
        task_name: taskName,
        status,
      }),
    onSuccess: () => {
      onSaved();
    },
  });

  return (
    <Modal title="Equipment Preventive Maintenance & Calibration Logs" open={open} onCancel={onClose} footer={null} width={750}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card" style={{ background: '#f8fafc' }}>
          <Title level={5} style={{ margin: '0 0 8px 0' }}>Log Maintenance Check</Title>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
            <Select value={instId} onChange={setInstId} placeholder="Analyzer">
              {instruments.map((i) => (
                <Option key={i.id} value={i.id}>{i.name}</Option>
              ))}
            </Select>
            <Select value={taskType} onChange={setTaskType}>
              <Option value="daily">Daily Check</Option>
              <Option value="weekly">Weekly Cleaning</Option>
              <Option value="monthly">Monthly Calibration</Option>
              <Option value="breakdown">Breakdown Fault</Option>
            </Select>
          </div>
          <Input value={taskName} onChange={(e) => setTaskName(e.target.value)} style={{ marginBottom: 8 }} />
          <Button type="primary" onClick={() => logMutation.mutate()} loading={logMutation.isPending}>
            Save Maintenance Check
          </Button>
        </div>

        <div style={{ maxHeight: 280, overflowY: 'auto' }}>
          <table style={{ width: '100%', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: 6 }}>Date</th>
                <th style={{ padding: 6 }}>Instrument</th>
                <th style={{ padding: 6 }}>Type</th>
                <th style={{ padding: 6 }}>Task</th>
                <th style={{ padding: 6 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 6 }}>{new Date(l.created_at).toLocaleDateString()}</td>
                  <td style={{ padding: 6 }}>{l.instrument_name}</td>
                  <td style={{ padding: 6 }}><Tag>{l.task_type}</Tag></td>
                  <td style={{ padding: 6 }}>{l.task_name}</td>
                  <td style={{ padding: 6 }}><Tag color={l.status === 'passed' ? 'success' : 'error'}>{l.status}</Tag></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}

function InterfaceIngestModal({
  open,
  onClose,
  instruments,
  onIngested,
}: {
  open: boolean;
  onClose: () => void;
  instruments: Awaited<ReturnType<typeof listInstruments>>;
  onIngested: () => void;
}) {
  const { session } = useAuth();
  const [instId, setInstId] = useState(instruments[0]?.id || '');
  const [protocol, setProtocol] = useState('hl7');
  const [payload, setPayload] = useState('MSH|^~\\&|SYSMEX|LAB|HMS|HOSP|20260924||ORU^R01|MSG001|P|2.3.1\nOBR|1||SPEC-0001|CBC-DIFF\nOBX|1|NM|HGB||14.2|g/dL|12-17|N|||F');
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const ingestMutation = useMutation({
    mutationFn: () =>
      ingestInterfaceMessage(session!.token, {
        instrument_id: instId,
        raw_payload: payload,
        protocol,
      }),
    onSuccess: (res) => {
      setResultMsg(`Successfully parsed: Barcode ${res.extracted.specimen_barcode || 'N/A'}, Result ${res.extracted.result_value || 'N/A'}`);
      onIngested();
    },
  });

  return (
    <Modal title="Interface Middleware & Analyzer File Simulator" open={open} onCancel={onClose} footer={null} width={650}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Paragraph type="secondary">
          Simulates inbound messages from analyzer middleware (HL7 ORU messages, ASTM LIS2-A2 packets, or CSV file drops).
        </Paragraph>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Select value={instId} onChange={setInstId}>
            {instruments.map((i) => (
              <Option key={i.id} value={i.id}>{i.name}</Option>
            ))}
          </Select>
          <Select value={protocol} onChange={setProtocol}>
            <Option value="hl7">HL7 v2.3.1 / v2.5</Option>
            <Option value="astm_lis2">ASTM / LIS2-A2</Option>
            <Option value="vendor_file">CSV / File Drop (SPEC,TEST,VAL,FLAG)</Option>
          </Select>
        </div>

        <Input.TextArea rows={4} value={payload} onChange={(e) => setPayload(e.target.value)} />

        {resultMsg && <Alert message={resultMsg} type="success" showIcon />}

        <Button type="primary" onClick={() => ingestMutation.mutate()} loading={ingestMutation.isPending}>
          Simulate Middleware Ingest & Parse
        </Button>
      </div>
    </Modal>
  );
}
