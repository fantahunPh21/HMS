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

  useEffect(() => {
    if (!token) return;

    void triggerSync(token);

    function handleOnline() {
      void triggerSync(token!);
    }
    window.addEventListener('online', handleOnline);

    const interval = setInterval(() => {
      if (navigator.onLine) void triggerSync(token!);
    }, PERIODIC_SYNC_INTERVAL_MS);

    return () => {
      window.removeEventListener('online', handleOnline);
      clearInterval(interval);
    };
  }, [token]);
}
