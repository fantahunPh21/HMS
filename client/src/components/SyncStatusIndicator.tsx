import { useEffect, useState } from 'react';
import { Badge } from 'antd';
import { db } from '../lib/db';
import { useI18n } from '../i18n/I18nContext';

/**
 * Shows staff whether they're working online or offline, how many records
 * are queued to sync, and — distinctly — how many need manual review
 * (a conflict or rejection the background sync engine, src/lib/syncEngine.ts,
 * will never auto-retry) per guide Section 7.
 */
export function SyncStatusIndicator() {
  const { t } = useI18n();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [needsReviewCount, setNeedsReviewCount] = useState(0);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const [pending, needsReview] = await Promise.all([
        db.syncQueue.where('status').equals('pending').count(),
        db.syncQueue.where('status').anyOf('conflict', 'rejected').count(),
      ]);
      if (!cancelled) {
        setPendingCount(pending);
        setNeedsReviewCount(needsReview);
      }
    };
    void poll();
    const interval = setInterval(() => void poll(), 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return (
    <div role="status" aria-live="polite" className={`sync-status${isOnline ? '' : ' offline'}`}>
      <Badge status={isOnline ? 'success' : 'error'} />
      <span>{isOnline ? t('sync.online') : t('sync.offline')}</span>
      {pendingCount > 0 && <span> — {pendingCount} {t('sync.queued')}</span>}
      {needsReviewCount > 0 && (
        <span className="sync-needs-review"> — {needsReviewCount} {t('sync.needReview')}</span>
      )}
    </div>
  );
}
