import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Alert, Typography } from 'antd';
import { UserOutlined, LockOutlined, LoginOutlined } from '@ant-design/icons';
import { login } from '../api/auth';
import { ApiError } from '../lib/api';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from './AuthContext';
import { getDefaultRouteForPermissions } from './navigation';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';

const { Title, Text } = Typography;

export function LoginPage() {
  const { session, permissions, login: setSession } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (session) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-badge" aria-hidden="true">
            H
          </div>
          <Title level={2} style={{ margin: 0, color: 'var(--color-primary-dark)' }}>
            HMS
          </Title>
          <Text type="secondary" className="login-subtitle" style={{ display: 'block', marginTop: 8 }}>
            {t('auth.signedInAs')} {session.name} ({session.role}).
          </Text>
          <Button
            type="primary"
            onClick={() => navigate(getDefaultRouteForPermissions(permissions))}
            style={{ marginTop: 16 }}
            block
          >
            {t('auth.goToDashboard')}
          </Button>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const newSession = await login(staffId, pin);
      setSession(newSession);
      const rolePerms = DEFAULT_ROLE_PERMISSIONS[newSession.role] ?? [];
      navigate(getDefaultRouteForPermissions(rolePerms));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.loginFailed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-badge" aria-hidden="true">
          H
        </div>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.4rem', color: 'var(--color-primary-dark)' }}>
          {t('auth.loginTitle')}
        </h1>
        <p className="login-subtitle">{t('auth.loginSubtitle')}</p>
        
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'left' }}
        >
          <div>
            <label htmlFor="staff-id" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
              {t('auth.staffId')}
            </label>
            <Input
              id="staff-id"
              prefix={<UserOutlined style={{ color: '#94a3b8' }} />}
              placeholder={t('auth.staffIdPlaceholder')}
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              autoComplete="username"
              required
              size="large"
            />
          </div>
          <div>
            <label htmlFor="pin" style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
              {t('auth.pin')}
            </label>
            <Input.Password
              id="pin"
              prefix={<LockOutlined style={{ color: '#94a3b8' }} />}
              placeholder={t('auth.pinPlaceholder')}
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoComplete="current-password"
              required
              size="large"
            />
          </div>
          {error && <Alert message={error} type="error" showIcon role="alert" style={{ textAlign: 'left' }} />}
          <Button
            type="primary"
            htmlType="submit"
            loading={isSubmitting}
            disabled={isSubmitting}
            icon={<span aria-hidden="true"><LoginOutlined /></span>}
            aria-label={t('auth.signIn')}
            size="large"
            block
            style={{ marginTop: 4 }}
          >
            {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
          </Button>
        </form>
      </div>
    </div>
  );
}
