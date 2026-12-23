import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, Alert, Typography } from 'antd';
import type { InputRef } from 'antd';
import { UserOutlined, LockOutlined, SwapOutlined } from '@ant-design/icons';
import { login } from '../api/auth';
import { ApiError } from '../lib/api';
import { useAuth } from './AuthContext';

const { Title, Text } = Typography;

/**
 * PIN quick-switch (guide Section 8): swaps the active staff member on a
 * shared terminal without a full re-login — same login endpoint as
 * LoginPage, but as an in-place modal so the underlying screen (and its
 * state) never unmounts. Any staff member can switch in with their own
 * staff_id + PIN, including switching back to the outgoing user.
 */
export function PinSwitch({ onClose }: { onClose: () => void }) {
  const { switchUser } = useAuth();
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
      setError(err instanceof ApiError ? err.message : 'Switch failed');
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
            Switch user
          </Title>
          <Text type="secondary" style={{ fontSize: '0.85rem' }}>
            Fast PIN switch for shared hospital terminals
          </Text>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <label
              htmlFor="switch-staff-id"
              style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}
            >
              Staff ID
            </label>
            <Input
              id="switch-staff-id"
              ref={staffIdInputRef}
              prefix={<UserOutlined style={{ color: '#94a3b8' }} />}
              placeholder="e.g. STF-2"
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
              PIN
            </label>
            <Input.Password
              id="switch-pin"
              prefix={<LockOutlined style={{ color: '#94a3b8' }} />}
              placeholder="Enter PIN"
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
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isSubmitting}
              disabled={isSubmitting}
              icon={<span aria-hidden="true"><SwapOutlined /></span>}
            >
              {isSubmitting ? 'Switching…' : 'Switch'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
