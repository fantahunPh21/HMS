import { useQuery } from '@tanstack/react-query';
import { Card, Typography, Alert, Tag } from 'antd';
import {
  HomeOutlined,
  WarningOutlined,
  DollarOutlined,
  RiseOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import { getHospitalAnalytics, type HospitalAnalyticsDashboard } from '../api/analytics';
import { ApiError } from '../lib/api';

const { Text } = Typography;

function BedOccupancyWidget({ data }: { data: HospitalAnalyticsDashboard['bed_occupancy'] }) {
  return (
    <Card
      title={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
            <HomeOutlined style={{ marginRight: 8, color: 'var(--color-primary)' }} />
            Bed Occupancy &amp; Ward Capacity
          </span>
          <Tag color={data.overall_occupancy_rate > 85 ? 'error' : 'blue'}>
            Occupancy Rate: {data.overall_occupancy_rate}%
          </Tag>
        </div>
      }
      aria-label="Bed occupancy metrics"
    >
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <div className="stat-tile">
          <div className="stat-tile-label">Total Beds</div>
          <div className="stat-tile-value">{data.total_beds}</div>
        </div>
        <div className="stat-tile stat-tile--info">
          <div className="stat-tile-label">Occupied</div>
          <div className="stat-tile-value">{data.total_occupied}</div>
        </div>
        <div className="stat-tile stat-tile--success">
          <div className="stat-tile-label">Available</div>
          <div className="stat-tile-value">{data.total_available}</div>
        </div>
        <div className={`stat-tile ${data.overall_occupancy_rate > 85 ? 'stat-tile--danger' : ''}`}>
          <div className="stat-tile-label">Overall Occupancy Rate</div>
          <div className="stat-tile-value">{data.overall_occupancy_rate}%</div>
        </div>
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th>Ward</th>
            <th className="num">Total Beds</th>
            <th className="num">Occupied</th>
            <th className="num">Available</th>
            <th className="num">Occupancy Rate</th>
          </tr>
        </thead>
        <tbody>
          {data.wards.map((w) => (
            <tr key={w.ward_id}>
              <td>
                <strong>{w.ward_name}</strong>
              </td>
              <td className="num">{w.total_beds}</td>
              <td className="num">{w.occupied_beds}</td>
              <td className="num">{w.available_beds}</td>
              <td className="num">
                <Tag color={w.occupancy_rate > 85 ? 'error' : w.occupancy_rate > 50 ? 'warning' : 'success'}>
                  {w.occupancy_rate}%
                </Tag>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function InventoryAlertsWidget({ alerts }: { alerts: HospitalAnalyticsDashboard['inventory_alerts'] }) {
  return (
    <Card
      title={
        <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
          <WarningOutlined style={{ marginRight: 8, color: '#d97706' }} />
          Pharmacy Stockouts &amp; Expiry Warnings
        </span>
      }
      aria-label="Inventory and stockout alerts"
    >
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <div className="stat-tile stat-tile--danger">
          <div className="stat-tile-label">Stockouts</div>
          <div className="stat-tile-value">{alerts.out_of_stock_count}</div>
        </div>
        <div className="stat-tile stat-tile--warning">
          <div className="stat-tile-label">Low Stock</div>
          <div className="stat-tile-value">{alerts.low_stock_count}</div>
        </div>
        <div className="stat-tile stat-tile--danger">
          <div className="stat-tile-label">Expired</div>
          <div className="stat-tile-value">{alerts.expired_count}</div>
        </div>
        <div className="stat-tile stat-tile--warning">
          <div className="stat-tile-label">Near Expiry (&lt;30 days)</div>
          <div className="stat-tile-value">{alerts.near_expiry_count}</div>
        </div>
      </div>

      {alerts.alerts.length === 0 ? (
        <Text type="secondary">No stockouts or expiry alerts at this time. All inventory levels are healthy.</Text>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Code</th>
              <th>Stock Level</th>
              <th>Reorder Level</th>
              <th>Expiry Date</th>
              <th className="num">Alert</th>
            </tr>
          </thead>
          <tbody>
            {alerts.alerts.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                </td>
                <td>
                  <code>{item.item_code}</code>
                </td>
                <td>
                  {item.stock_qty} {item.unit}
                </td>
                <td>
                  {item.reorder_level} {item.unit}
                </td>
                <td>{item.expiry_date || 'N/A'}</td>
                <td className="num">
                  <span
                    className={`pill ${
                      item.alert_type === 'out_of_stock' || item.alert_type === 'expired'
                        ? 'pill--danger'
                        : 'pill--warning'
                    }`}
                  >
                    {item.alert_type.toUpperCase().replace(/_/g, ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function RevenueMetricsWidget({ revenue }: { revenue: HospitalAnalyticsDashboard['revenue'] }) {
  return (
    <Card
      title={
        <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
          <DollarOutlined style={{ marginRight: 8, color: '#0f766e' }} />
          Revenue &amp; Payer Distribution
        </span>
      }
      aria-label="Hospital revenue and billing analytics"
    >
      <div className="stat-grid">
        <div className="stat-tile">
          <div className="stat-tile-label">Total Invoiced / Billed</div>
          <div className="stat-tile-value">ETB {revenue.total_billed.toLocaleString()}</div>
        </div>
        <div className="stat-tile stat-tile--success">
          <div className="stat-tile-label">Cash Receipts Collected</div>
          <div className="stat-tile-value">ETB {revenue.cash_revenue.toLocaleString()}</div>
        </div>
        <div className="stat-tile stat-tile--info">
          <div className="stat-tile-label">CBHI (Insurance Claims)</div>
          <div className="stat-tile-value">ETB {revenue.cbhi_revenue.toLocaleString()}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">Fee Waiver (Indigent Care)</div>
          <div className="stat-tile-value">ETB {revenue.fee_waiver_amount.toLocaleString()}</div>
        </div>
      </div>
    </Card>
  );
}

function ClinicalActivityWidget({ activity }: { activity: HospitalAnalyticsDashboard['activity'] }) {
  const rows: [string, keyof HospitalAnalyticsDashboard['activity']['today']][] = [
    ['OPD Consultations', 'opd_visits'],
    ['Inpatient Admissions', 'admissions'],
    ['Inpatient Discharges', 'discharges'],
    ['Laboratory Tests Ordered', 'lab_orders'],
    ['Prescriptions Dispensed', 'prescriptions_dispensed'],
    ['Outbound Referrals', 'referrals_out'],
    ['Inbound Referrals', 'referrals_in'],
  ];

  return (
    <Card
      title={
        <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
          <RiseOutlined style={{ marginRight: 8, color: 'var(--color-primary)' }} />
          Clinical Encounters &amp; Activity Trends
        </span>
      }
      aria-label="Clinical volume and activity trends"
    >
      <table className="data-table">
        <thead>
          <tr>
            <th>Service Area</th>
            <th className="num">Today</th>
            <th className="num">This Month</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              <td className="num"><strong>{activity.today[key]}</strong></td>
              <td className="num"><strong>{activity.this_month[key]}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function AnalyticsDashboardPage() {
  const { session } = useAuth();

  const analyticsQuery = useQuery({
    queryKey: ['analytics', 'dashboard'],
    queryFn: () => getHospitalAnalytics(session!.token),
    enabled: Boolean(session),
    refetchInterval: 30000,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <h1>Hospital Operational Dashboard</h1>
          <Text type="secondary">
            High-level executive metrics for bed capacity, drug stockouts, billing revenue, and clinical volume.
          </Text>
        </div>
        {analyticsQuery.data && (
          <span className="page-header-meta">
            <Tag color="cyan">Updated: {new Date(analyticsQuery.data.generated_at).toLocaleTimeString()}</Tag>
          </span>
        )}
      </div>

      {analyticsQuery.isLoading && <p>Loading hospital analytics…</p>}
      {analyticsQuery.error && (
        <Alert
          message={analyticsQuery.error instanceof ApiError ? analyticsQuery.error.message : 'Failed to load analytics dashboard'}
          type="error"
          showIcon
          role="alert"
        />
      )}

      {analyticsQuery.data && (
        <>
          <BedOccupancyWidget data={analyticsQuery.data.bed_occupancy} />
          <InventoryAlertsWidget alerts={analyticsQuery.data.inventory_alerts} />
          <RevenueMetricsWidget revenue={analyticsQuery.data.revenue} />
          <ClinicalActivityWidget activity={analyticsQuery.data.activity} />
        </>
      )}
    </div>
  );
}
