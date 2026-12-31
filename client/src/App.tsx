import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { ConfigProvider, Button, Dropdown, Input, Modal, Tag, Segmented, Alert, message } from 'antd';
import type { MenuProps } from 'antd';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import type { TranslationKey } from './i18n/translations';
import { updateMyProfile } from './api/auth';
import { ApiError } from './lib/api';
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
  EditOutlined,
  DownOutlined,
} from '@ant-design/icons';
import { useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { PinSwitch } from './auth/PinSwitch';
import { RequireAuth } from './auth/RequireAuth';
import { canAccessRoute, ROUTE_ACCESS } from './auth/navigation';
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

const BASE_NAV_ITEMS: Array<{ to: string; labelKey: TranslationKey; icon: JSX.Element }> = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: <DashboardOutlined /> },
  { to: '/registration', labelKey: 'nav.registration', icon: <UserAddOutlined /> },
  { to: '/opd', labelKey: 'nav.opd', icon: <MedicineBoxOutlined /> },
  { to: '/ipd', labelKey: 'nav.ipd', icon: <AuditOutlined /> },
  { to: '/lab', labelKey: 'nav.lab', icon: <ExperimentOutlined /> },
  { to: '/pharmacy', labelKey: 'nav.pharmacy', icon: <ShopOutlined /> },
  { to: '/referrals', labelKey: 'nav.referrals', icon: <SendOutlined /> },
  { to: '/emr', labelKey: 'nav.emr', icon: <FileTextOutlined /> },
  { to: '/billing', labelKey: 'nav.billing', icon: <DollarOutlined /> },
  { to: '/reports', labelKey: 'nav.reports', icon: <BarChartOutlined /> },
];

function LanguageSwitcher() {
  const { lang, setLang } = useI18n();
  return (
    <Segmented
      size="small"
      aria-label="Language"
      value={lang}
      onChange={(val) => setLang(val as 'en' | 'am')}
      options={[
        { label: 'EN', value: 'en' },
        { label: 'አማ', value: 'am' },
      ]}
      style={{ background: 'rgba(255,255,255,0.2)', color: 'white' }}
    />
  );
}

function EditProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, login } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState(session?.name ?? '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!session) return null;

  async function handleSave() {
    if (!session) return;
    setError(null);
    setIsSaving(true);
    try {
      const updated = await updateMyProfile(session.token, {
        name: name.trim(),
        ...(pin.trim() ? { pin: pin.trim() } : {}),
      });
      login({ ...session, name: updated.name });
      message.success(t('profile.updated'));
      setPin('');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={t('profile.title')}
      onCancel={onClose}
      onOk={handleSave}
      okText={t('profile.saveChanges')}
      cancelText={t('common.cancel')}
      confirmLoading={isSaving}
      destroyOnHidden
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div>
          <label htmlFor="profile-name" style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>
            {t('profile.name')}
          </label>
          <Input
            id="profile-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="profile-pin" style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>
            {t('profile.newPin')}
          </label>
          <Input.Password
            id="profile-pin"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder={t('profile.newPinPlaceholder')}
            inputMode="numeric"
            autoComplete="new-password"
          />
        </div>
        {error && <Alert message={error} type="error" showIcon />}
      </div>
    </Modal>
  );
}

function SessionBar({
  onSwitchUser,
  onEditProfile,
}: {
  onSwitchUser: () => void;
  onEditProfile: () => void;
}) {
  const { session, logout } = useAuth();
  const { t } = useI18n();

  if (!session) {
    return <span className="session-bar">{t('session.notSignedIn')}</span>;
  }

  const items: MenuProps['items'] = [
    {
      key: 'info',
      disabled: true,
      label: (
        <div style={{ lineHeight: 1.3, padding: '2px 0' }}>
          <div style={{ fontWeight: 600, color: '#0f172a' }}>{session.name}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {session.staffId} • {session.role}
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'edit-profile',
      icon: <EditOutlined />,
      label: t('session.editProfile'),
      onClick: onEditProfile,
    },
    {
      key: 'switch-user',
      icon: <SwapOutlined />,
      label: t('session.switchUser'),
      onClick: onSwitchUser,
    },
    { type: 'divider' },
    {
      key: 'sign-out',
      icon: <LogoutOutlined />,
      label: t('session.signOut'),
      danger: true,
      onClick: () => void logout(),
    },
  ];

  return (
    <span className="session-bar">
      <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
        <Button
          type="text"
          className="session-user-trigger"
          aria-label="User menu"
        >
          <UserOutlined />
          <span className="session-user-name">{session.name}</span>
          <Tag color="cyan" style={{ margin: 0, fontWeight: 600, fontSize: '0.7rem' }}>
            {session.role}
          </Tag>
          <DownOutlined style={{ fontSize: '0.7rem', opacity: 0.85 }} />
        </Button>
      </Dropdown>
    </span>
  );
}

function AppShell() {
  const { session, permissions } = useAuth();
  const { t } = useI18n();
  const [isSwitchingUser, setIsSwitchingUser] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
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
      ? [{ to: '/settings', labelKey: 'nav.settings' as TranslationKey, icon: <SettingOutlined /> }]
      : []),
  ].filter((item) => canAccessRoute(item.to, permissions));

  const permsFor = (path: string) => ROUTE_ACCESS.find((r) => r.path === path)?.requiredAny;

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#0f4c81',
          colorSuccess: '#16a34a',
          colorWarning: '#d97706',
          colorError: '#dc2626',
          colorInfo: '#0284c7',
          colorBgLayout: '#f4f6f9',
          colorBorderSecondary: '#e2e8f0',
          borderRadius: 8,
          fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`,
        },
        components: {
          Card: {
            headerBg: '#f8fafc',
            paddingLG: 20,
          },
          Table: {
            headerBg: '#f8fafc',
            headerColor: '#475569',
            rowHoverBg: '#f0f7ff',
          },
          Button: {
            fontWeight: 500,
          },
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
                  {t(item.labelKey)}
                </NavLink>
              ))}
            </nav>
          )}
          <LanguageSwitcher />
          <SessionBar
            onSwitchUser={() => setIsSwitchingUser(true)}
            onEditProfile={() => setIsEditingProfile(true)}
          />
          <SyncStatusIndicator />
        </header>

        <main className="app-main">
          <Routes>
            <Route path="/" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <RequireAuth requiredPermissions={permsFor('/dashboard')}>
                  <AnalyticsDashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/registration"
              element={
                <RequireAuth requiredPermissions={permsFor('/registration')}>
                  <RegistrationPage />
                </RequireAuth>
              }
            />
            <Route
              path="/opd"
              element={
                <RequireAuth requiredPermissions={permsFor('/opd')}>
                  <OpdPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ipd"
              element={
                <RequireAuth requiredPermissions={permsFor('/ipd')}>
                  <IpdPage />
                </RequireAuth>
              }
            />
            <Route
              path="/lab"
              element={
                <RequireAuth requiredPermissions={permsFor('/lab')}>
                  <LabPage />
                </RequireAuth>
              }
            />
            <Route
              path="/pharmacy"
              element={
                <RequireAuth requiredPermissions={permsFor('/pharmacy')}>
                  <PharmacyPage />
                </RequireAuth>
              }
            />
            <Route
              path="/referrals"
              element={
                <RequireAuth requiredPermissions={permsFor('/referrals')}>
                  <ReferralsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/emr"
              element={
                <RequireAuth requiredPermissions={permsFor('/emr')}>
                  <EmrPage />
                </RequireAuth>
              }
            />
            <Route
              path="/billing"
              element={
                <RequireAuth requiredPermissions={permsFor('/billing')}>
                  <BillingPage />
                </RequireAuth>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireAuth requiredPermissions={permsFor('/reports')}>
                  <ReportsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/settings"
              element={
                <RequireAuth requiredPermissions={permsFor('/settings')}>
                  <SettingsPage />
                </RequireAuth>
              }
            />
          </Routes>
        </main>

        {isSwitchingUser && <PinSwitch onClose={() => setIsSwitchingUser(false)} />}
        {isEditingProfile && (
          <EditProfileModal open={isEditingProfile} onClose={() => setIsEditingProfile(false)} />
        )}
      </div>
    </ConfigProvider>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
