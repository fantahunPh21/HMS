import { useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { triggerSync } from './syncEngine';

const PERIODIC_SYNC_INTERVAL_MS = 30_000;

/**
 * Owns the side effects that drive background sync: on mount, whenever the
 * browser regains connectivity, and periodically as a safety net while
 * online. Mounted once at the App level (see App.tsx) — individual writes
 * also kick off an immediate attempt themselves (see offlineWrite.ts).
 */
export function useOfflineSync(): void {
  const { session } = useAuth();
  const token = session?.token;
  const staffId = session?.staffId;

  useEffect(() => {
    if (!token || !staffId) return;
    const author = { token, staffId };

    void triggerSync(author);

    function handleOnline() {
      void triggerSync(author);
    }
    window.addEventListener('online', handleOnline);

    const interval = setInterval(() => {
      if (navigator.onLine) void triggerSync(author);
    }, PERIODIC_SYNC_INTERVAL_MS);

    return () => {
      window.removeEventListener('online', handleOnline);
      clearInterval(interval);
    };
  }, [token, staffId]);
}
