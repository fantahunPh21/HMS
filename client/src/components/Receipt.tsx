import { Button, Typography, Tag, Divider } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import type { LocalInvoice } from '../lib/db';
import { useAuth } from '../auth/AuthContext';
import { getSettings } from '../api/settings';
import { StatusBadge } from './StatusBadge';

const { Title, Text } = Typography;

export interface ReceiptPaymentInfo {
  receipt_number?: string;
  method?: string;
  reference_number?: string | null;
}

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  telebirr: 'Telebirr',
  cbe_birr: 'CBE Birr / Bank Transfer',
  card_pos: 'Card POS',
  bank_transfer: 'Bank Transfer',
  insurance_receivable: 'Insurance Claim Receivable',
  waiver_grant: 'Fee Waiver Grant',
};

export function Receipt({
  invoice,
  paymentInfo,
  onClose,
}: {
  invoice: LocalInvoice;
  paymentInfo?: ReceiptPaymentInfo | null;
  onClose?: () => void;
}) {
  const { session } = useAuth();
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => getSettings(session?.token),
    staleTime: 60_000,
  });

  const settings = settingsQuery.data;
  const hospitalName = settings?.hospital_name || 'Hospital Receipt';
  const hospitalSubtitle = settings?.hospital_subtitle || 'Primary Hospital';
  const currency = settings?.currency_code || 'ETB';
  const footerText = settings?.receipt_footer_text || 'Official Hospital Payment Voucher';
  const headerText = settings?.receipt_header_text;

  return (
    <div
      className="card receipt"
      style={{
        background: '#fff',
        border: '1px solid #cbd5e1',
        borderRadius: 8,
        padding: '1.75rem',
        maxWidth: 480,
        boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {settings?.logo_url && (
            <img
              src={settings.logo_url}
              alt="Logo"
              style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: 4 }}
            />
          )}
          <div>
            <Title level={3} style={{ margin: 0, color: 'var(--color-primary-dark)', fontSize: '1.25rem' }}>
              {hospitalName}
            </Title>
            <Text type="secondary" style={{ fontSize: '0.85rem' }}>
              {hospitalSubtitle}
            </Text>
          </div>
        </div>
        <StatusBadge status={invoice.status} />
      </div>

      {headerText && (
        <div style={{ marginTop: 8, fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>
          {headerText}
        </div>
      )}

      <Divider style={{ margin: '12px 0' }} />

      <div style={{ fontSize: '0.9rem', marginBottom: 12, lineHeight: 1.6 }}>
        {paymentInfo?.receipt_number && (
          <p style={{ margin: '0 0 4px' }}>
            <strong>Receipt #:</strong> {paymentInfo.receipt_number}
          </p>
        )}
        <p style={{ margin: '0 0 4px' }}>
          <strong>Invoice #:</strong> {invoice.invoice_id ?? 'Pending sync'}
        </p>
        <p style={{ margin: '0 0 4px' }}>
          <strong>Patient:</strong> {invoice.mrn} — {invoice.full_name}
        </p>
        {invoice.payer_category && (
          <p style={{ margin: '0 0 4px' }}>
            <strong>Payer:</strong> <Tag color="blue">{invoice.payer_category}</Tag>
          </p>
        )}
        {paymentInfo?.method && (
          <p style={{ margin: '0 0 4px' }}>
            <strong>Payment Method:</strong> {METHOD_LABELS[paymentInfo.method] ?? paymentInfo.method}
          </p>
        )}
        {paymentInfo?.reference_number && (
          <p style={{ margin: '0 0 4px' }}>
            <strong>Reference #:</strong> {paymentInfo.reference_number}
          </p>
        )}
        <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>
          <strong>Date:</strong> {new Date(invoice.created_at).toLocaleString()}
        </p>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', margin: '12px 0', fontSize: '0.9rem' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #cbd5e1', color: '#475569', textAlign: 'left', fontSize: '0.8rem' }}>
            <th style={{ padding: '6px 0' }}>Item</th>
            <th style={{ padding: '6px 8px', textAlign: 'center' }}>Qty</th>
            <th style={{ padding: '6px 8px', textAlign: 'right' }}>Unit price</th>
            <th style={{ padding: '6px 0', textAlign: 'right' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.line_items.map((item, i) => (
            <tr key={`${item.description}-${i}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ padding: '8px 0' }}>{item.description}</td>
              <td style={{ padding: '8px', textAlign: 'center' }}>{item.qty}</td>
              <td style={{ padding: '8px', textAlign: 'right' }}>{item.unit_price.toFixed(2)}</td>
              <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 500 }}>
                {(item.qty * item.unit_price).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="receipt-total" style={{ borderTop: '2px solid #0f4c81', fontSize: '1.05rem', fontWeight: 700 }}>
            <td colSpan={3} style={{ padding: '10px 0' }}>Total ({currency})</td>
            <td style={{ padding: '10px 0', textAlign: 'right', color: 'var(--color-primary)' }}>
              {Number(invoice.amount).toFixed(2)}
            </td>
          </tr>
        </tfoot>
      </table>

      <div
        className="receipt-footer"
        style={{
          marginTop: 18,
          paddingTop: 12,
          borderTop: '1px dashed #cbd5e1',
          fontSize: '0.8rem',
          color: '#64748b',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
        }}
      >
        <div>
          <div>Served by: Cashier Desk</div>
          <div style={{ fontSize: '0.75rem', marginTop: 2, color: '#94a3b8' }}>{footerText}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>Signature: ____________________</div>
        </div>
      </div>

      <div className="no-print" style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        {onClose && (
          <Button onClick={onClose}>
            Close
          </Button>
        )}
        <Button
          type="primary"
          icon={<PrinterOutlined />}
          onClick={() => window.print()}
        >
          Print receipt
        </Button>
      </div>
    </div>
  );
}
