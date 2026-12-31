import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert, Card } from 'antd';
import type { Permission } from '@hms/shared';
import { useAuth } from './AuthContext';
import { hasAnyPermission } from './navigation';

/**
 * Hard navigation boundary, per authorization-enterprise's decision matrix
 * ("Frontend Router ... Hard navigation boundary"). Component-level soft
 * gating (e.g. hiding a button by permission) happens separately, inside
 * each screen.
 */
export function RequireAuth({
  children,
  requiredPermissions,
}: {
  children: ReactNode;
  requiredPermissions?: readonly Permission[];
}) {
  const { session, permissions } = useAuth();

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (requiredPermissions && !hasAnyPermission(permissions, requiredPermissions)) {
    return (
      <Card>
        <Alert
          type="error"
          showIcon
          message="Access Restricted"
          description="You do not have permission to access this page."
        />
      </Card>
    );
  }

  return <>{children}</>;
}
