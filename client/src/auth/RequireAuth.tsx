import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Hard navigation boundary, per authorization-enterprise's decision matrix
 * ("Frontend Router ... Hard navigation boundary"). Component-level soft
 * gating (e.g. hiding a button by permission) happens separately, inside
 * each screen.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth();

  if (!session) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
