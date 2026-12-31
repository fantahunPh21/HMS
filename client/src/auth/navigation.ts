import type { Permission } from '@hms/shared';

export interface RouteAccess {
  path: string;
  requiredAny: readonly Permission[];
}

export const ROUTE_ACCESS: readonly RouteAccess[] = [
  { path: '/dashboard', requiredAny: ['analytics:read'] },
  { path: '/registration', requiredAny: ['patient:write'] },
  { path: '/opd', requiredAny: ['opd:visit:read'] },
  {
    path: '/ipd',
    requiredAny: [
      'admission:create',
      'admission:chart:vitals',
      'admission:chart:nursing',
      'admission:chart:rounds',
      'admission:mar:administer',
      'admission:transfer',
      'admission:discharge',
      'ipd:handover',
    ],
  },
  { path: '/lab', requiredAny: ['lab:order:read', 'lab:sample:collect', 'lab:result:enter'] },
  { path: '/pharmacy', requiredAny: ['prescription:read', 'pharmacy:prescription:dispense'] },
  { path: '/referrals', requiredAny: ['referral:read'] },
  { path: '/emr', requiredAny: ['emr:read'] },
  { path: '/billing', requiredAny: ['billing:invoice:read'] },
  { path: '/reports', requiredAny: ['reports:read', 'hmis:export:read'] },
  { path: '/settings', requiredAny: ['settings:write'] },
];

export function hasAnyPermission(
  userPermissions: readonly Permission[],
  requiredAny: readonly Permission[],
): boolean {
  return requiredAny.some((perm) => userPermissions.includes(perm));
}

export function canAccessRoute(path: string, userPermissions: readonly Permission[]): boolean {
  const rule = ROUTE_ACCESS.find((r) => r.path === path);
  if (!rule) return true;
  return hasAnyPermission(userPermissions, rule.requiredAny);
}

/** First permitted landing page after sign-in (never drops a user on an Access Restricted screen). */
export function getDefaultRouteForPermissions(userPermissions: readonly Permission[]): string {
  const preferredOrder = [
    '/dashboard',
    '/pharmacy',
    '/lab',
    '/billing',
    '/opd',
    '/registration',
    '/ipd',
    '/reports',
    '/referrals',
    '/emr',
    '/settings',
  ];
  for (const path of preferredOrder) {
    if (canAccessRoute(path, userPermissions)) return path;
  }
  return '/';
}
