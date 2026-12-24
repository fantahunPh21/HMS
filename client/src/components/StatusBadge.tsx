import { Tag } from 'antd';
import { useI18n } from '../i18n/I18nContext';
import { translations, type TranslationKey } from '../i18n/translations';

const STATUS_COLORS: Record<string, string> = {
  registered: 'default',
  waiting: 'warning',
  pending: 'warning',
  triaged: 'cyan',
  in_consultation: 'processing',
  orders_placed: 'processing',
  results_pending: 'orange',
  results_released: 'purple',
  results_reviewed: 'cyan',
  admitted: 'blue',
  ready_for_discharge: 'lime',
  billed: 'geekblue',
  closed: 'success',
  completed: 'success',
  ordered: 'warning',
  payment_cleared: 'cyan',
  sample_collected: 'processing',
  received_in_lab: 'blue',
  in_progress: 'processing',
  result_entered: 'purple',
  resulted: 'success',
  verified: 'success',
  reviewed: 'success',
  rejected: 'error',
  dispensed: 'success',
  available: 'success',
  occupied: 'warning',
  paid: 'success',
  unpaid: 'error',
  cancelled: 'default',
};


export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const color = STATUS_COLORS[status] || 'default';
  const key = `status.${status}` as TranslationKey;
  const label = key in translations.en ? t(key) : status.replace(/_/g, ' ');
  return (
    <span className={`status-wrapper status-${status}`}>
      <Tag
        color={color}
        style={{
          margin: 0,
          textTransform: 'uppercase',
          fontWeight: 600,
          fontSize: '0.72rem',
          letterSpacing: '0.03em',
          borderRadius: 9999,
          paddingInline: 10,
        }}
      >
        {label}
      </Tag>
    </span>
  );
}
