import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Card, Button, Typography, Tag, Tabs, Row, Col, Alert, Progress, Space, Divider } from 'antd';
import {
  DownloadOutlined,
  ReloadOutlined,
  MedicineBoxOutlined,
  AuditOutlined,
  ExperimentOutlined,
  ShopOutlined,
  SendOutlined,
  DollarOutlined,
  CheckCircleOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  FileProtectOutlined,
  CalendarOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import {
  createHmisExport,
  getHmisPreview,
  listHmisExports,
  approveHmisExport,
  type CreateHmisExportInput,
  type CreateHmisExportResult,
  type HmisExportRecord,
  type HmisSummaryData,
} from '../api/hmisExports';
import { ApiError } from '../lib/api';
import { ETHIOPIAN_MONTHS } from '@hms/shared';

const { Title, Text, Paragraph } = Typography;

function getCurrentPeriod(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function triggerDownload(content: string, filename: string, contentType: string) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function IndicatorSummaryCards({ summary }: { summary: HmisSummaryData }) {
  return (
    <div className="stat-grid">
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: 'var(--color-primary)' }}>
          <span aria-hidden="true"><MedicineBoxOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>OPD Consultations</h3>
        </div>
        <div className="stat-tile-value" style={{ color: 'var(--color-primary-dark)' }}>{summary.opd.total_visits}</div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Male: {summary.opd.male_visits} | Female: {summary.opd.female_visits} | Unknown: {summary.opd.unknown_sex_visits || 0}</div>
          <div>Under 5 yrs: {summary.opd.under_5} | 5+ yrs: {summary.opd.age_5_and_above}</div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#d97706' }}>
          <span aria-hidden="true"><AuditOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Inpatient Care &amp; Mortality</h3>
        </div>
        <div className="stat-tile-value" style={{ color: '#d97706' }}>{summary.ipd.total_admissions}</div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Discharges: {summary.ipd.total_discharges} | Deaths: <strong style={{ color: '#dc2626' }}>{summary.ipd.died_count || 0}</strong></div>
          <div>Mortality: {summary.ipd.inpatient_mortality_rate || 0}% | ALOS: {summary.ipd.avg_length_of_stay_days || 0} days</div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#7c3aed' }}>
          <span aria-hidden="true"><ExperimentOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Laboratory &amp; Turnaround</h3>
        </div>
        <div className="stat-tile-value" style={{ color: '#7c3aed' }}>{summary.lab.total_orders}</div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Resulted: {summary.lab.total_resulted} | Panic / Flagged: {summary.lab.total_flagged}</div>
          <div>Avg Turnaround: {summary.lab.avg_turnaround_minutes || 0} min</div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#059669' }}>
          <span aria-hidden="true"><ShopOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Pharmacy &amp; Prescriptions</h3>
        </div>
        <div className="stat-tile-value" style={{ color: '#059669' }}>{summary.pharmacy.total_items_dispensed || summary.pharmacy.total_prescriptions}</div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Prescriptions: {summary.pharmacy.total_prescriptions}</div>
          <div>Stockouts: <Tag color={summary.pharmacy.stockout_items_count ? 'error' : 'success'}>{summary.pharmacy.stockout_items_count || 0} items</Tag></div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#2563eb' }}>
          <span aria-hidden="true"><SendOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Referrals &amp; Transfers</h3>
        </div>
        <div className="stat-tile-value" style={{ color: '#2563eb' }}>
          {summary.referrals.outbound_count + summary.referrals.inbound_count}
        </div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Outbound: {summary.referrals.outbound_count} | Inbound: {summary.referrals.inbound_count}</div>
          <div>Feedback Completed: {summary.referrals.feedback_received_count || 0}</div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#0f766e' }}>
          <span aria-hidden="true"><DollarOutlined style={{ fontSize: '1.2rem' }} /></span>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Financial &amp; Net Collections</h3>
        </div>
        <div className="stat-tile-value" style={{ color: '#0f766e' }}>ETB {summary.billing.net_cash_collected?.toLocaleString() || summary.billing.total_billed?.toLocaleString()}</div>
        <div className="text-muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
          <div>Net Cash: ETB {summary.billing.net_cash_collected?.toLocaleString()}</div>
          <div>CBHI Claims: ETB {summary.billing.cbhi_claims_billed?.toLocaleString()}</div>
          <div>Fee Waivers: ETB {summary.billing.fee_waiver_subsidy?.toLocaleString()}</div>
        </div>
      </Card>
    </div>
  );
}

function InpatientOutcomesSection({ ipd }: { ipd: HmisSummaryData['ipd'] }) {
  return (
    <Card size="small" style={{ borderRadius: 10, marginBottom: 16 }}>
      <Title level={4} style={{ margin: '0 0 12px' }}>Inpatient Discharges by Outcome &amp; Census</Title>
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#166534' }}>Recovered / Improved</div>
            <strong style={{ fontSize: '1.3rem', color: '#15803d' }}>{ipd.recovered_count || 0}</strong>
          </div>
        </Col>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#991b1b' }}>Inpatient Deaths</div>
            <strong style={{ fontSize: '1.3rem', color: '#dc2626' }}>{ipd.died_count || 0}</strong>
          </div>
        </Col>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#1e40af' }}>Referred Out</div>
            <strong style={{ fontSize: '1.3rem', color: '#2563eb' }}>{ipd.referred_count || 0}</strong>
          </div>
        </Col>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#92400e' }}>Against Medical Advice</div>
            <strong style={{ fontSize: '1.3rem', color: '#d97706' }}>{ipd.against_medical_advice_count || 0}</strong>
          </div>
        </Col>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#475569' }}>Absconded</div>
            <strong style={{ fontSize: '1.3rem', color: '#334155' }}>{ipd.absconded_count || 0}</strong>
          </div>
        </Col>
        <Col xs={12} sm={6} md={4}>
          <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', padding: 12, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: '0.8rem', color: '#6b21a8' }}>Midnight Census</div>
            <strong style={{ fontSize: '1.3rem', color: '#7e22ce' }}>{ipd.midnight_bed_census || ipd.currently_admitted}</strong>
          </div>
        </Col>
      </Row>
    </Card>
  );
}

function MorbidityTable({ diagnoses }: { diagnoses: HmisSummaryData['opd']['top_diagnoses'] }) {
  return (
    <section aria-label="Morbidity and disease surveillance" className="card">
      <h2>Top Disease Morbidity (ICD-10 Surveillance)</h2>
      {diagnoses.length === 0 ? (
        <p>No diagnosis records logged for this reporting period.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>ICD-10 Code</th>
              <th>Disease / Diagnosis</th>
              <th className="num">Under 5</th>
              <th className="num">5+ Years</th>
              <th className="num">Total Cases</th>
            </tr>
          </thead>
          <tbody>
            {diagnoses.map((item, idx) => (
              <tr key={item.code}>
                <td>
                  <Tag color={idx === 0 ? 'red' : idx < 3 ? 'orange' : 'default'}>#{idx + 1}</Tag>
                </td>
                <td>
                  <strong>{item.code}</strong>
                </td>
                <td>{item.name}</td>
                <td className="num">{item.under_5_count || 0}</td>
                <td className="num">{item.age_5_plus_count || 0}</td>
                <td className="num"><strong>{item.count}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ExportPanel({
  period,
  canCreate,
  onExportGenerated,
}: {
  period: string;
  canCreate: boolean;
  onExportGenerated: () => void;
}) {
  const { session } = useAuth();
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [indicatorSet, setIndicatorSet] = useState('full_hmis_indicators');
  const [lastExport, setLastExport] = useState<CreateHmisExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportMutation = useMutation({
    mutationFn: (input: CreateHmisExportInput) => createHmisExport(session!.token, input),
    onSuccess: (data) => {
      setLastExport(data);
      setError(null);
      triggerDownload(data.payload, data.filename, data.contentType);
      onExportGenerated();
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.message : 'Failed to generate DHIS2 export'),
  });

  function handleGenerate() {
    setError(null);
    exportMutation.mutate({
      period,
      format,
      indicator_set: indicatorSet,
    });
  }

  return (
    <Card size="small" style={{ borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', marginTop: 16 }}>
      <Title level={4} style={{ margin: '0 0 12px' }}>Generate Official HMIS / DHIS2 Export</Title>
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}

      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>Format:</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #cbd5e1' }}
          >
            <option value="json">DHIS2 DXF2 JSON (National Interoperability)</option>
            <option value="csv">MOH Standard CSV Spreadsheet</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>Dataset:</label>
          <select
            value={indicatorSet}
            onChange={(e) => setIndicatorSet(e.target.value)}
            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #cbd5e1' }}
          >
            <option value="full_hmis_indicators">Full Hospital HMIS &amp; Morbidity Dataset</option>
            <option value="monthly_morbidity_mortality">Monthly Morbidity &amp; Mortality Summary</option>
          </select>
        </div>

        <div style={{ marginTop: 18 }}>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            aria-label="Generate & Export"
            loading={exportMutation.isPending}
            disabled={!canCreate}
            onClick={handleGenerate}
            style={{ background: '#059669' }}
          >
            Generate &amp; Export
          </Button>
        </div>
      </div>

      {lastExport && (
        <Alert
          type="success"
          style={{ marginTop: 14 }}
          message={
            <div>
              <strong>Export Generated Successfully:</strong> {lastExport.export.export_id} (Version {lastExport.export.version})
              <div style={{ fontSize: '0.78rem', color: '#065f46', marginTop: 4, fontFamily: 'monospace' }}>
                SHA-256 Checksum: {lastExport.checksum}
              </div>
            </div>
          }
        />
      )}
    </Card>
  );
}

function ExportHistoryList({ exports, onApprove }: { exports: HmisExportRecord[]; onApprove?: (id: string) => void }) {
  const { session, permissions } = useAuth();
  const canApprove = permissions.includes('hmis:export:approve') || permissions.includes('reports:export');

  return (
    <Card size="small" style={{ borderRadius: 10, marginTop: 16 }}>
      <Title level={4} style={{ margin: '0 0 12px' }}>Export Log &amp; Approval Lifecycle</Title>
      {exports.length === 0 ? (
        <p style={{ color: '#64748b' }}>No exports generated yet.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Export ID</th>
              <th>Period</th>
              <th>Version</th>
              <th>Status</th>
              <th>Completeness</th>
              <th>Generated By</th>
              <th>Approval</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {exports.map((rec) => (
              <tr key={rec.id}>
                <td><strong>{rec.export_id}</strong></td>
                <td>
                  {rec.period}
                  {rec.ethiopian_period && <Tag style={{ marginLeft: 6 }}>{rec.ethiopian_period}</Tag>}
                </td>
                <td>v{rec.version}</td>
                <td>
                  <Tag color={rec.status === 'approved' ? 'success' : rec.status === 'submitted' ? 'blue' : 'gold'}>
                    {rec.status}
                  </Tag>
                </td>
                <td>
                  {rec.completeness_score != null ? `${rec.completeness_score}%` : '100%'}
                </td>
                <td>{rec.submitter_name || 'System'}</td>
                <td>
                  {rec.approver_name ? (
                    <span style={{ fontSize: '0.85rem', color: '#166534' }}>
                      <CheckCircleOutlined style={{ marginRight: 4 }} />
                      {rec.approver_name}
                    </span>
                  ) : canApprove && rec.status !== 'approved' ? (
                    <Button size="small" type="primary" onClick={() => onApprove?.(rec.id)}>
                      Approve
                    </Button>
                  ) : (
                    <span style={{ color: '#94a3b8' }}>Pending</span>
                  )}
                </td>
                <td>
                  <a
                    href={`/api/hmis-exports/${rec.id}/download`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <DownloadOutlined /> Download
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function ReportsPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<string>(getCurrentPeriod());
  const [activeTab, setActiveTab] = useState<'indicators' | 'morbidity' | 'inpatient' | 'history'>('indicators');

  const canRead = permissions.includes('hmis:export:read') || permissions.includes('reports:read');
  const canCreate = permissions.includes('hmis:export:create') || permissions.includes('reports:export');

  const previewQuery = useQuery({
    queryKey: ['hmis', 'preview', period],
    queryFn: () => getHmisPreview(session!.token, period),
    enabled: Boolean(session && canRead),
  });

  const exportsQuery = useQuery({
    queryKey: ['hmis', 'exports'],
    queryFn: () => listHmisExports(session!.token),
    enabled: Boolean(session && canRead),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveHmisExport(session!.token, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hmis', 'exports'] });
    },
  });

  if (!canRead && !canCreate) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <Alert
          type="error"
          message="Access Restricted"
          description="You do not have permission to view or export HMIS and facility reports."
          showIcon
        />
      </div>
    );
  }

  const summary = previewQuery.data;

  return (
    <div style={{ padding: '1.25rem', maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header & Period Bar */}
      <Card size="small" style={{ borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <SafetyCertificateOutlined style={{ fontSize: '1.5rem', color: '#059669' }} />
              <Title level={4} style={{ margin: 0 }}>HMIS &amp; National Health Indicator Reporting</Title>
            </div>
            <Text type="secondary" style={{ fontSize: '0.82rem' }}>
              Indicator Dictionary • Local Timezone (UTC+3) • DHIS2 Interoperability • Checksum Verifications
            </Text>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CalendarOutlined style={{ color: '#64748b' }} />
              <label htmlFor="report-period-select" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Period:</label>
              <input
                id="report-period-select"
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>
            {summary?.ethiopian_period && (
              <Tag color="cyan">EC: {summary.ethiopian_period}</Tag>
            )}
            <Button icon={<ReloadOutlined />} onClick={() => previewQuery.refetch()}>
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {/* Data Quality & Completeness Banner */}
      {summary?.data_quality && (
        <Card size="small" style={{ borderRadius: 10, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
          <Row gutter={[16, 16]} align="middle">
            <Col xs={24} md={8}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Progress
                  type="circle"
                  percent={summary.data_quality.completeness_score}
                  size={54}
                  status={summary.data_quality.completeness_score >= 90 ? 'success' : 'normal'}
                />
                <div>
                  <strong>Data Quality Score</strong>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {summary.data_quality.is_valid ? 'Validation checks passed' : `${summary.data_quality.validation_warnings.length} warning(s)`}
                  </div>
                </div>
              </div>
            </Col>
            <Col xs={24} md={16}>
              {summary.data_quality.validation_warnings.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {summary.data_quality.validation_warnings.map((w, i) => (
                    <Text key={i} type="warning" style={{ fontSize: '0.8rem' }}>
                      <WarningOutlined style={{ marginRight: 4 }} /> {w}
                    </Text>
                  ))}
                </div>
              ) : (
                <Text type="success" style={{ fontSize: '0.85rem' }}>
                  <CheckCircleOutlined style={{ marginRight: 6 }} />
                  Demographics, age categories, and financial reconciliations are internally consistent.
                </Text>
              )}
            </Col>
          </Row>
        </Card>
      )}

      {/* Main Content Tabs */}
      {summary && (
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as typeof activeTab)}
          items={[
            {
              key: 'indicators',
              label: 'Facility Overview',
              children: (
                <div>
                  <IndicatorSummaryCards summary={summary} />
                  <InpatientOutcomesSection ipd={summary.ipd} />
                  <ExportPanel
                    period={period}
                    canCreate={canCreate}
                    onExportGenerated={() => exportsQuery.refetch()}
                  />
                </div>
              ),
            },
            {
              key: 'morbidity',
              label: `Morbidity Surveillance (${summary.opd.top_diagnoses.length})`,
              children: <MorbidityTable diagnoses={summary.opd.top_diagnoses} />,
            },
            {
              key: 'inpatient',
              label: 'Inpatient Care & Mortality',
              children: <InpatientOutcomesSection ipd={summary.ipd} />,
            },
            {
              key: 'history',
              label: `Export Log (${exportsQuery.data?.length || 0})`,
              children: (
                <ExportHistoryList
                  exports={exportsQuery.data || []}
                  onApprove={(id) => approveMutation.mutate(id)}
                />
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
