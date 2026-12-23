import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { ConfigProvider, Button, Space, Tag } from 'antd';
import {
  DashboardOutlined,
  UserAddOutlined,
  MedicineBoxOutlined,
  AuditOutlined,
  ExperimentOutlined,
  ShopOutlined,
  SendOutlined,
  FileTextOutlined,
  DollarOutlined,
  BarChartOutlined,
  SettingOutlined,
  SwapOutlined,
  LogoutOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { PinSwitch } from './auth/PinSwitch';
import { RequireAuth } from './auth/RequireAuth';
import { SyncStatusIndicator } from './components/SyncStatusIndicator';
import { useOfflineSync } from './lib/useOfflineSync';
import { getSettings } from './api/settings';
import { BillingPage } from './routes/BillingPage';
import { IpdPage } from './routes/IpdPage';
import { LabPage } from './routes/LabPage';
import { OpdPage } from './routes/OpdPage';
import { PharmacyPage } from './routes/PharmacyPage';
import { RegistrationPage } from './routes/RegistrationPage';
import { ReferralsPage } from './routes/ReferralsPage';
import { ReportsPage } from './routes/ReportsPage';
import { EmrPage } from './routes/EmrPage';
import { AnalyticsDashboardPage } from './routes/AnalyticsDashboardPage';
import { SettingsPage } from './routes/SettingsPage';

const BASE_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: <DashboardOutlined /> },
  { to: '/registration', label: 'Registration', icon: <UserAddOutlined /> },
  { to: '/opd', label: 'OPD', icon: <MedicineBoxOutlined /> },
  { to: '/ipd', label: 'IPD', icon: <AuditOutlined /> },
  { to: '/lab', label: 'Lab', icon: <ExperimentOutlined /> },
  { to: '/pharmacy', label: 'Pharmacy', icon: <ShopOutlined /> },
  { to: '/referrals', label: 'Referrals', icon: <SendOutlined /> },
  { to: '/emr', label: 'EMR', icon: <FileTextOutlined /> },
  { to: '/billing', label: 'Billing', icon: <DollarOutlined /> },
  { to: '/reports', label: 'Reports', icon: <BarChartOutlined /> },
];

function SessionBar({ onSwitchUser }: { onSwitchUser: () => void }) {
  const { session, logout } = useAuth();

  if (!session) {
    return <span className="session-bar">Not signed in</span>;
  }

  return (
    <span className="session-bar">
      <span className="session-user-badge">
        <UserOutlined />
        <strong>{session.name}</strong>
        <Tag color="cyan" style={{ margin: 0, fontWeight: 600 }}>
          {session.role}
        </Tag>
      </span>
      <Space size="small">
        <Button
          type="primary"
          ghost
          size="small"
          icon={<span aria-hidden="true"><SwapOutlined /></span>}
          onClick={onSwitchUser}
          style={{ borderColor: 'rgba(255,255,255,0.6)', color: 'white' }}
        >
          Switch user
        </Button>
        <Button
          danger
          size="small"
          icon={<span aria-hidden="true"><LogoutOutlined /></span>}
          onClick={logout}
          style={{ background: 'rgba(220, 38, 38, 0.2)', borderColor: 'rgba(255,255,255,0.4)', color: 'white' }}
        >
          Sign out
        </Button>
      </Space>
    </span>
  );
}

export function App() {
  const { session, permissions } = useAuth();
  const [isSwitchingUser, setIsSwitchingUser] = useState(false);
  useOfflineSync();

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => getSettings(session?.token),
    staleTime: 60_000,
  });

  const hospitalName = settingsQuery.data?.hospital_name ?? 'HMS';
  const logoUrl = settingsQuery.data?.logo_url;

  const navItems = [
    ...BASE_NAV_ITEMS,
    ...(permissions.includes('settings:write')
      ? [{ to: '/settings', label: 'Settings', icon: <SettingOutlined /> }]
      : []),
  ];

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#0f4c81',
          colorSuccess: '#16a34a',
          colorWarning: '#d97706',
          colorError: '#dc2626',
          colorInfo: '#0284c7',
          borderRadius: 8,
          fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`,
        },
      }}
    >
      <div>
        <header className="app-header">
          <NavLink to="/" className="brand-wrapper">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Hospital Logo"
                style={{ height: 28, width: 28, borderRadius: 6, objectFit: 'contain' }}
              />
            ) : (
              <span className="brand-badge">{hospitalName.charAt(0) || 'H'}</span>
            )}
            <span className="brand">{hospitalName}</span>
          </NavLink>
          {session && (
            <nav className="app-nav">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => (isActive ? 'active' : '')}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
          <SessionBar onSwitchUser={() => setIsSwitchingUser(true)} />
          <SyncStatusIndicator />
        </header>

        <main className="app-main">
          <Routes>
            <Route path="/" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <AnalyticsDashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/registration"
              element={
                <RequireAuth>
                  <RegistrationPage />
                </RequireAuth>
              }
            />
            <Route
              path="/opd"
              element={
                <RequireAuth>
                  <OpdPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ipd"
              element={
                <RequireAuth>
                  <IpdPage />
                </RequireAuth>
              }
            />
            <Route
              path="/lab"
              element={
                <RequireAuth>
                  <LabPage />
                </RequireAuth>
              }
            />
            <Route
              path="/pharmacy"
              element={
                <RequireAuth>
                  <PharmacyPage />
                </RequireAuth>
              }
            />
            <Route
              path="/referrals"
              element={
                <RequireAuth>
                  <ReferralsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/emr"
              element={
                <RequireAuth>
                  <EmrPage />
                </RequireAuth>
              }
            />
            <Route
              path="/billing"
              element={
                <RequireAuth>
                  <BillingPage />
                </RequireAuth>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireAuth>
                  <ReportsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/settings"
              element={
                <RequireAuth>
                  <SettingsPage />
                </RequireAuth>
              }
            />
          </Routes>
        </main>

        {isSwitchingUser && <PinSwitch onClose={() => setIsSwitchingUser(false)} />}
      </div>
    </ConfigProvider>
  );
}
