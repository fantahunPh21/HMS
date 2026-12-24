import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  Card,
  Button,
  Input,
  InputNumber,
  Tabs,
  Typography,
  Row,
  Col,
  Alert,
  Divider,
  Tag,
  Space,
  message,
} from 'antd';
import {
  BankOutlined,
  EnvironmentOutlined,
  DollarOutlined,
  PrinterOutlined,
  SettingOutlined,
  SaveOutlined,
  PictureOutlined,
  HomeOutlined,
  SendOutlined,
} from '@ant-design/icons';
import type { HospitalSettings, UpdateHospitalSettingsInput } from '@hms/shared';
import { useAuth } from '../auth/AuthContext';
import { getSettings, updateSettings } from '../api/settings';
import { WardsAndBedsSettings } from '../components/WardsAndBedsSettings';
import { ReferralFacilitiesSettings } from '../components/ReferralFacilitiesSettings';
import { ServiceFeesSettings } from '../components/ServiceFeesSettings';
import { ApiError } from '../lib/api';

const { Title, Text, Paragraph } = Typography;

export function SettingsPage() {
  const { session, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<UpdateHospitalSettingsInput>({});
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canEdit = permissions.includes('settings:write');

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => getSettings(session?.token),
    enabled: Boolean(session),
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setForm({
        hospital_name: settingsQuery.data.hospital_name,
        hospital_subtitle: settingsQuery.data.hospital_subtitle,
        facility_code: settingsQuery.data.facility_code,
        logo_url: settingsQuery.data.logo_url ?? '',
        phone: settingsQuery.data.phone ?? '',
        email: settingsQuery.data.email ?? '',
        address: settingsQuery.data.address ?? '',
        region: settingsQuery.data.region ?? '',
        woreda: settingsQuery.data.woreda ?? '',
        currency_code: settingsQuery.data.currency_code,
        opd_consultation_fee: settingsQuery.data.opd_consultation_fee,
        receipt_header_text: settingsQuery.data.receipt_header_text ?? '',
        receipt_footer_text: settingsQuery.data.receipt_footer_text ?? '',
        offline_sync_interval_seconds: settingsQuery.data.offline_sync_interval_seconds,
      });
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (input: UpdateHospitalSettingsInput) => {
      return updateSettings(session!.token, input);
    },
    onSuccess: (updated: HospitalSettings) => {
      setSaveSuccess(true);
      setErrorMessage(null);
      void message.success('Hospital settings updated successfully');
      queryClient.setQueryData(['settings'], updated);
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      setTimeout(() => setSaveSuccess(false), 4000);
    },
    onError: (err) => {
      setSaveSuccess(false);
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to save settings');
    },
  });

  if (!canEdit) {
    return (
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <Alert
          message="Access Restricted"
          description="You do not have permission to modify hospital settings. Only System Administrators can access this area."
          type="warning"
          showIcon
        />
      </div>
    );
  }

  function handleChange(field: keyof UpdateHospitalSettingsInput, value: unknown) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleSave() {
    setErrorMessage(null);
    setSaveSuccess(false);
    saveMutation.mutate(form);
  }

  const tabItems = [
    {
      key: 'branding',
      label: (
        <span>
          <BankOutlined style={{ marginRight: 6 }} />
          Hospital Identity &amp; Branding
        </span>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <label htmlFor="setting-hospital-name" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Hospital / Facility Name *
              </label>
              <Input
                id="setting-hospital-name"
                value={form.hospital_name ?? ''}
                onChange={(e) => handleChange('hospital_name', e.target.value)}
                placeholder="e.g. Bishoftu Primary Hospital"
                size="large"
                required
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Appears on top navigation, login screen, reports, and receipts.
              </Text>
            </Col>
            <Col xs={24} md={12}>
              <label htmlFor="setting-hospital-subtitle" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Hospital Subtitle / Affiliation
              </label>
              <Input
                id="setting-hospital-subtitle"
                value={form.hospital_subtitle ?? ''}
                onChange={(e) => handleChange('hospital_subtitle', e.target.value)}
                placeholder="e.g. Ministry of Health — Ethiopia"
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Sub-heading shown below hospital name.
              </Text>
            </Col>
          </Row>

          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <label htmlFor="setting-facility-code" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Facility Code / HMIS Identifier *
              </label>
              <Input
                id="setting-facility-code"
                value={form.facility_code ?? ''}
                onChange={(e) => handleChange('facility_code', e.target.value)}
                placeholder="e.g. F-ETH-AA-042"
                size="large"
                required
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                National HMIS facility identifier for DHIS2 reporting.
              </Text>
            </Col>
            <Col xs={24} md={12}>
              <label htmlFor="setting-logo-url" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Logo Image URL or Base64 Data
              </label>
              <Input
                id="setting-logo-url"
                value={form.logo_url ?? ''}
                onChange={(e) => handleChange('logo_url', e.target.value)}
                placeholder="https://... or data:image/png;base64,..."
                prefix={<PictureOutlined style={{ color: '#94a3b8' }} />}
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Optional custom hospital logo icon or URL.
              </Text>
            </Col>
          </Row>

          {form.logo_url && (
            <Card size="small" style={{ background: '#f8fafc', maxWidth: 300 }}>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Logo Preview:
              </Text>
              <img
                src={form.logo_url}
                alt="Hospital Logo Preview"
                style={{ maxHeight: 60, maxWidth: '100%', objectFit: 'contain' }}
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </Card>
          )}
        </div>
      ),
    },
    {
      key: 'contact',
      label: (
        <span>
          <EnvironmentOutlined style={{ marginRight: 6 }} />
          Location &amp; Contact
        </span>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <label htmlFor="setting-phone" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Official Telephone / Helpline
              </label>
              <Input
                id="setting-phone"
                value={form.phone ?? ''}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="e.g. +251 11 123 4567"
                size="large"
              />
            </Col>
            <Col xs={24} md={12}>
              <label htmlFor="setting-email" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Official Email Address
              </label>
              <Input
                id="setting-email"
                type="email"
                value={form.email ?? ''}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="e.g. info@hospital.gov.et"
                size="large"
              />
            </Col>
          </Row>

          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <label htmlFor="setting-region" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Region / Administrative State
              </label>
              <Input
                id="setting-region"
                value={form.region ?? ''}
                onChange={(e) => handleChange('region', e.target.value)}
                placeholder="e.g. Addis Ababa / Oromia / Amhara"
                size="large"
              />
            </Col>
            <Col xs={24} md={12}>
              <label htmlFor="setting-woreda" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Woreda / Zone
              </label>
              <Input
                id="setting-woreda"
                value={form.woreda ?? ''}
                onChange={(e) => handleChange('woreda', e.target.value)}
                placeholder="e.g. Woreda 03"
                size="large"
              />
            </Col>
          </Row>

          <div>
            <label htmlFor="setting-address" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
              Physical Address / Campus Location
            </label>
            <Input.TextArea
              id="setting-address"
              value={form.address ?? ''}
              onChange={(e) => handleChange('address', e.target.value)}
              placeholder="e.g. Central District, Street 4, Addis Ababa, Ethiopia"
              rows={2}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'billing',
      label: (
        <span>
          <DollarOutlined style={{ marginRight: 6 }} />
          Financial &amp; Billing
        </span>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={6}>
              <label htmlFor="setting-currency" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Currency Code *
              </label>
              <Input
                id="setting-currency"
                value={form.currency_code ?? 'ETB'}
                onChange={(e) => handleChange('currency_code', e.target.value)}
                placeholder="e.g. ETB"
                size="large"
                required
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Currency used on invoices &amp; receipts.
              </Text>
            </Col>
            <Col xs={24} md={6}>
              <label htmlFor="setting-registration-fee" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Registration / Card Fee
              </label>
              <InputNumber
                id="setting-registration-fee"
                min={0}
                step={5}
                style={{ width: '100%' }}
                value={form.registration_fee ?? 50}
                onChange={(val) => handleChange('registration_fee', val ?? 0)}
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Default new patient / card fee.
              </Text>
            </Col>
            <Col xs={24} md={6}>
              <label htmlFor="setting-consultation-fee" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                OPD Consultation Fee *
              </label>
              <InputNumber
                id="setting-consultation-fee"
                min={0}
                step={5}
                style={{ width: '100%' }}
                value={form.opd_consultation_fee ?? 100}
                onChange={(val) => handleChange('opd_consultation_fee', val ?? 0)}
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Base outpatient consultation fee.
              </Text>
            </Col>
            <Col xs={24} md={6}>
              <label htmlFor="setting-default-lab-fee" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Default Lab Test Fee
              </label>
              <InputNumber
                id="setting-default-lab-fee"
                min={0}
                step={5}
                style={{ width: '100%' }}
                value={form.default_lab_fee ?? 100}
                onChange={(val) => handleChange('default_lab_fee', val ?? 0)}
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Fallback price if test is unlisted below.
              </Text>
            </Col>
          </Row>

          <ServiceFeesSettings currencyCode={form.currency_code ?? 'ETB'} />
        </div>
      ),
    },
    {
      key: 'receipt',
      label: (
        <span>
          <PrinterOutlined style={{ marginRight: 6 }} />
          Receipt &amp; Printing
        </span>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div>
            <label htmlFor="setting-receipt-header" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
              Receipt Header Title
            </label>
            <Input
              id="setting-receipt-header"
              value={form.receipt_header_text ?? ''}
              onChange={(e) => handleChange('receipt_header_text', e.target.value)}
              placeholder="e.g. Official Patient Medical Receipt"
              size="large"
            />
          </div>

          <div>
            <label htmlFor="setting-receipt-footer" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
              Printable Receipt Footer Note &amp; Policy
            </label>
            <Input.TextArea
              id="setting-receipt-footer"
              value={form.receipt_footer_text ?? ''}
              onChange={(e) => handleChange('receipt_footer_text', e.target.value)}
              placeholder="e.g. Thank you for choosing our hospital. Keep this receipt for reference."
              rows={3}
            />
            <Text type="secondary" style={{ fontSize: '0.8rem' }}>
              Printed at the bottom of all cashier payment vouchers and patient receipts.
            </Text>
          </div>
        </div>
      ),
    },
    {
      key: 'system',
      label: (
        <span>
          <SettingOutlined style={{ marginRight: 6 }} />
          System &amp; Offline Sync
        </span>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <label htmlFor="setting-sync-interval" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Offline Background Sync Interval (seconds) *
              </label>
              <InputNumber
                id="setting-sync-interval"
                min={5}
                max={300}
                style={{ width: '100%' }}
                value={form.offline_sync_interval_seconds ?? 30}
                onChange={(val) => handleChange('offline_sync_interval_seconds', val ?? 30)}
                size="large"
              />
              <Text type="secondary" style={{ fontSize: '0.8rem' }}>
                Frequency for automatic IndexedDB queue push when internet/LAN connectivity is detected.
              </Text>
            </Col>
            <Col xs={24} md={12}>
              <Card size="small" style={{ background: '#f8fafc' }}>
                <Text strong style={{ display: 'block', marginBottom: 4 }}>
                  System Information
                </Text>
                <Paragraph style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  <strong>HMS Engine:</strong> Primary Hospital Edition (Offline-First)
                  <br />
                  <strong>Database Version:</strong> PostgreSQL 16+ / Schema v{settingsQuery.data?.version ?? 1}
                  <br />
                  <strong>Local Storage:</strong> IndexedDB (Dexie.js)
                </Paragraph>
              </Card>
            </Col>
          </Row>
        </div>
      ),
    },
    {
      key: 'wards-beds',
      label: (
        <span>
          <HomeOutlined /> Wards &amp; Beds
        </span>
      ),
      children: <WardsAndBedsSettings />,
    },
    {
      key: 'referral-facilities',
      label: (
        <span>
          <SendOutlined /> Referral Facilities
        </span>
      ),
      children: <ReferralFacilitiesSettings />,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <Title level={2} style={{ margin: 0, color: 'var(--color-primary-dark)', fontSize: '1.4rem' }}>
            Hospital &amp; System Settings
          </Title>
          <Text type="secondary">
            Manage hospital identity, branding logo, facility identifiers, contact details, and print templates.
          </Text>
        </div>
        <Space>
          <Tag color="geekblue" style={{ fontSize: '0.85rem', padding: '4px 10px' }}>
            Role: {session?.role}
          </Tag>
        </Space>
      </div>

      {saveSuccess && (
        <Alert
          message="Settings Saved"
          description="Hospital settings and branding updated successfully."
          type="success"
          showIcon
          role="status"
        />
      )}

      {errorMessage && (
        <Alert
          message="Save Error"
          description={errorMessage}
          type="error"
          showIcon
          role="alert"
        />
      )}

      <Card>
        <Tabs defaultActiveKey="branding" items={tabItems} />

        <Divider style={{ margin: '24px 0 16px' }} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <Button
            type="primary"
            icon={<span aria-hidden="true"><SaveOutlined /></span>}
            size="large"
            onClick={handleSave}
            loading={saveMutation.isPending}
            disabled={saveMutation.isPending}
            aria-label="Save settings"
          >
            {saveMutation.isPending ? 'Saving settings…' : 'Save settings'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
