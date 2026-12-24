import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, Alert, Typography } from 'antd';
import type { InputRef } from 'antd';
import { UserOutlined, LockOutlined, SwapOutlined } from '@ant-design/icons';
import { login } from '../api/auth';
import { ApiError } from '../lib/api';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from './AuthContext';

const { Title, Text } = Typography;

export function PinSwitch({ onClose }: { onClose: () => void }) {
  const { switchUser } = useAuth();
  const { t } = useI18n();
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const staffIdInputRef = useRef<InputRef>(null);

  useEffect(() => {
    staffIdInputRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const newSession = await login(staffId, pin);
      switchUser(newSession);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('pinSwitch.failed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Switch user"
        className="modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ marginBottom: 16 }}>
          <Title level={3} style={{ margin: 0, color: 'var(--color-primary-dark)' }}>
            {t('pinSwitch.title')}
          </Title>
          <Text type="secondary" style={{ fontSize: '0.85rem' }}>
            {t('pinSwitch.subtitle')}
          </Text>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <label
              htmlFor="switch-staff-id"
              style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
            >
              {t('auth.staffId')}
            </label>
            <Input
              id="switch-staff-id"
              ref={staffIdInputRef}
              prefix={<UserOutlined style={{ color: '#94a3b8' }} />}
              placeholder={t('pinSwitch.staffIdPlaceholder')}
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              autoComplete="username"
              required
              size="middle"
            />
          </div>
          <div>
            <label
              htmlFor="switch-pin"
              style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
            >
              {t('auth.pin')}
            </label>
            <Input.Password
              id="switch-pin"
              prefix={<LockOutlined style={{ color: '#94a3b8' }} />}
              placeholder={t('pinSwitch.pinPlaceholder')}
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoComplete="current-password"
              required
              size="middle"
            />
          </div>
          {error && <Alert message={error} type="error" showIcon role="alert" />}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <Button type="default" onClick={onClose}>
              {t('pinSwitch.cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isSubmitting}
              disabled={isSubmitting}
              icon={<span aria-hidden="true"><SwapOutlined /></span>}
            >
              {isSubmitting ? t('pinSwitch.switching') : t('pinSwitch.switch')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
