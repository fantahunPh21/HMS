---
name: authorization-enterprise
description: Generic enterprise permission-based access control (PBAC) — resource:action permissions, JWT claims, service-layer enforcement, frontend route guards, TanStack Query session state, React <Authorize> primitive. Backend-agnostic (Spring Boot, NestJS, Node, Go, etc.). Composable with enterprise-foundation, security-enterprise, rest-api-enterprise, spring-boot-3x-enterprise, nestjs-10x-enterprise, react-19-enterprise, react-18-enterprise, react-17-enterprise, react-16-enterprise.
---

# Authorization Enterprise — PBAC Standards

**Source:** Derived from full-stack authorization best practices. Backend-agnostic. Composable with all enterprise skills.

**Authority note:** This skill is the single source of truth for the permission model (field name, string format, JWT shape) across all composable skills. If a framework-specific skill (e.g. `nestjs-10x-enterprise`) shows a conflicting authorization pattern, the pattern defined here wins — the framework skill should be read as needing its guard/decorator names and field references reconciled to this one.

---

## Core Philosophy: Permission-Based Access Control (PBAC)

| Concept | Standard |
|---------|----------|
| **Unit** | `resource:action` (e.g., `employee:read`, `leave:approve`, `report:export`) |
| **Backend** | Evaluates permissions at service layer (not just HTTP layer) |
| **Frontend** | UI gating via `<Authorize permission="resource:action">` primitive |
| **Transport** | JWT `permissions` claim array (no role strings in business logic) |
| **State** | TanStack Query server state (not Context/Zustand) |

**LLM Guardrail:** Never write role-check logic (`if (user.role === 'ADMIN')`). Always use resource:action permissions.

---

## 1. Permission Dictionary (Single Source of Truth)

### Definition File (Shared/Generated)
```typescript
// shared/auth/permissions.ts — generated from OpenAPI or maintained centrally
export enum Permission {
  // Employee domain
  EMPLOYEE_READ = 'employee:read',
  EMPLOYEE_WRITE = 'employee:write',
  EMPLOYEE_TERMINATE = 'employee:terminate',
  
  // Leave domain
  LEAVE_REQUEST_CREATE = 'leave:request:create',
  LEAVE_REQUEST_READ_OWN = 'leave:request:read:own',
  LEAVE_REQUEST_READ_TEAM = 'leave:request:read:team',
  LEAVE_REQUEST_APPROVE = 'leave:request:approve',
  LEAVE_REQUEST_RECALL = 'leave:request:recall',
  
  // Balance domain
  BALANCE_READ_OWN = 'balance:read:own',
  BALANCE_READ_TEAM = 'balance:read:team',
  BALANCE_ADJUST = 'balance:adjust',
  
  // Report domain
  REPORT_VIEW = 'report:view',
  REPORT_EXPORT = 'report:export',
  
  // Admin domain
  SETTINGS_MANAGE = 'settings:manage',
  USER_MANAGE = 'user:manage',
  ROLE_MANAGE = 'role:manage',
}

// Type-safe permission set
export type PermissionSet = ReadonlySet<Permission>;
```

**LLM Guardrail:** Permission strings are the ONLY authorization primitive. All backend checks, frontend gates, and JWT claims use these exact strings.

---

## 2. Backend Enforcement (Generic Patterns)

### 2.1 JWT Payload Structure (Standard)
```json
{
  "sub": "user-123",
  "company_id": 5,
  "permissions": [
    "employee:read",
    "employee:write",
    "leave:request:create",
    "leave:request:approve",
    "report:export"
  ],
  "iat": 1699956600,
  "exp": 1699960200,
  "jti": "a1b2c3d4"
}
```

**Note on revocation lag:** embedding `permissions[]` directly in the JWT means a mid-session revocation (e.g. an admin pulls `leave:request:approve` from a user) doesn't take effect until the token expires or is refreshed. Keep access-token `exp` short (minutes, not hours) and re-issue on refresh so this window stays small; don't rely on long-lived tokens with embedded permissions.

### 2.2 Service-Layer Enforcement (Backend-Agnostic)

**Principle:** Authorization happens at the **service/usecase layer**, not controller/router layer. This ensures security even when service is called from:
- REST endpoints
- GraphQL resolvers
- Message queue consumers
- Scheduled jobs
- CLI tools

#### Pattern: Explicit Permission Check
```typescript
// TypeScript (NestJS / Node / Go equivalent)
interface AuthorizationService {
  assertPermission(userId: string, permission: Permission): Promise<void>;
  assertPermissionOrThrow(userId: string, permission: Permission): void;
}

// Usage in service
class LeaveRequestService {
  constructor(
    private auth: AuthorizationService,
    private repo: LeaveRequestRepository
  ) {}

  async approve(requestId: string, userId: string) {
    // Enforce at service entry point
    this.auth.assertPermissionOrThrow(userId, Permission.LEAVE_REQUEST_APPROVE);
    
    // Business logic proceeds only if authorized
    const request = await this.repo.findByIdOrThrow(requestId);
    request.approve(userId);
    return this.repo.save(request);
  }
}
```

#### Pattern: Decorator/Annotation (Spring Boot / NestJS)
```java
// Spring Boot
@Service
@RequiredArgsConstructor
public class LeaveRequestService {
    
    @PreAuthorize("hasAuthority('leave:request:approve')")
    @Transactional
    public LeaveRequest approve(UUID requestId, UUID userId) { ... }
}
```

```typescript
// NestJS — this is the canonical NestJS pattern; nestjs-10x-enterprise's
// guard/decorator names and JWT field references must match this one
// (field name `permissions`, resource:action string format).
@Injectable()
export class LeaveRequestService {
  
  @UseGuards(PermissionsGuard)
  @RequirePermissions(Permission.LEAVE_REQUEST_APPROVE)
  async approve(requestId: string, userId: string) { ... }
}
```

**LLM Guardrail:** 
- ✅ Enforce at service layer (use case entry)
- ✅ Never only at controller/router layer
- ✅ Never leak Spring Security / NestJS guards into domain models

### 2.3 Resource-Level Authorization (Ownership/Team)

```typescript
async function assertLeaveRequestAccess(
  auth: AuthorizationService,
  userId: string,
  requestId: string,
  requiredPermission: Permission
): Promise<LeaveRequest> {
  const request = await repo.findByIdOrThrow(requestId);
  
  // Check explicit permission
  await auth.assertPermissionOrThrow(userId, requiredPermission);
  
  // Check resource ownership/team scoping
  const canAccess = await canUserAccessRequest(userId, request);
  if (!canAccess) throw new ForbiddenError('Access denied to this resource');
  
  return request;
}
```

---

## 3. Frontend Architecture (React 19/18/17/16, Vue, etc.)

### 3.1 Session State — TanStack Query (Server State)
```typescript
// hooks/useAuthSession.ts
import { useQuery } from '@tanstack/react-query';
import { authClient } from '@/shared/api/authClient';
import { Permission } from '@/shared/auth/permissions';

interface AuthSession {
  user: UserProfile;
  permissions: Permission[];
  isAuthenticated: boolean;
}

export const useAuthSession = () => {
  const { data, isLoading, error } = useQuery<AuthSession>({
    queryKey: ['auth', 'session'],
    queryFn: async () => {
      const response = await authClient.get('/api/v1/auth/me');
      return {
        user: response.data.user,
        permissions: response.data.permissions as Permission[],
        isAuthenticated: true,
      };
    },
    staleTime: 15 * 60 * 1000, // 15 min cache
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return false;
      return failureCount < 3;
    },
  });

  return {
    user: data?.user ?? null,
    permissions: data?.permissions ?? [],
    isAuthenticated: data?.isAuthenticated ?? false,
    isLoading,
    error,
  };
};
```

**Note on staleness:** the 15-minute `staleTime` means a permission revoked server-side can still gate UI as "allowed" client-side for up to 15 minutes. On any `403` response from a mutation, invalidate the `['auth', 'session']` query (`queryClient.invalidateQueries(['auth', 'session'])`) so the next render reflects the server's current view rather than waiting out the cache window.

### 3.2 `<Authorize>` Primitive Component
```tsx
// components/Authorize.tsx
import { ReactNode, useContext } from 'react';
import { AuthSessionContext } from '@/shared/context/AuthSessionContext';
import { Permission } from '@/shared/auth/permissions';

interface AuthorizeProps {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
  requireAll?: boolean; // default: false (any permission)
}

export const Authorize = ({ 
  permission, 
  children, 
  fallback = null, 
  requireAll = false 
}: AuthorizeProps) => {
  const { permissions, isLoading } = useContext(AuthSessionContext);
  
  if (isLoading) {
    return <Skeleton variant="rectangular" className="h-full w-full" />;
  }
  
  const hasPermission = permissions.includes(permission);
  
  return hasPermission ? <>{children}</> : <>{fallback}</>;
};

// Usage
<Authorize permission={Permission.LEAVE_REQUEST_APPROVE} fallback={<LockedBadge />}>
  <ApproveButton onClick={handleApprove} />
</Authorize>
```

### 3.3 Route Guards (React Router v7 / Next.js / Vue Router)

#### React Router v7 Loader Guard
```typescript
// routes/leave-requests/_layout.tsx
import { queryClient } from '@/shared/lib/queryClient';
import { Permission } from '@/shared/auth/permissions';

export const loader = async () => {
  const session = queryClient.getQueryData<AuthSession>(['auth', 'session']);
  
  if (!session?.permissions.includes(Permission.LEAVE_REQUEST_READ_TEAM)) {
    throw new Response('Forbidden', { status: 403 });
  }
  
  // Pre-fetch data for layout
  await queryClient.prefetchQuery({
    queryKey: ['leave-requests', 'team'],
    queryFn: () => api.getTeamLeaveRequests(),
  });
  
  return null;
};
```

#### Next.js Middleware (Edge)
```typescript
// middleware.ts
import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';

export async function middleware(request: NextRequest) {
  const token = request.cookies.get('access_token')?.value;
  if (!token) return redirect('/login');
  
  const payload = await verifyToken(token);
  const required = getRequiredPermission(request.nextUrl.pathname);
  
  if (required && !payload.permissions?.includes(required)) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  
  return NextResponse.next();
}
```

---

## 4. Decision Matrix

| Layer | Technology | Responsibility | Failure Resolution |
|-------|------------|----------------|-------------------|
| **Backend Service** | `@PreAuthorize` / `assertPermission()` | Absolute source of truth | Returns `403` JSON (RFC 7807) |
| **API Gateway** | JWT validation + coarse filter | Early rejection, rate limiting | `401` / `403` |
| **Frontend Router** | React Router `loader` / Middleware | Hard navigation boundary | Throws `Response(403)` → ErrorBoundary |
| **Frontend Data** | TanStack Query `useMutation` | Optimistic UI + safe revert | Reverts cache, shows toast |
| **Frontend UI** | `<Authorize permission="x">` | Conditional render (hide/disable) | Renders `fallback` or `null` |

---

## 5. LLM Guardrails (Copy into Prompt)

```text
[SYSTEM MANDATE: FULL-STACK PBAC AUTHORIZATION]
1. PERMISSIONS ONLY: Use resource:action strings (employee:read, leave:approve). Never role strings (ADMIN, MANAGER).
2. BACKEND TRUTH: Enforce at service/usecase layer via @PreAuthorize / assertPermission(). Never only at controller/router.
3. FRONTEND GATING: All visual gating via <Authorize permission="resource:action"> primitive. No raw permission checks in JSX.
4. SESSION STATE: User permissions managed by TanStack Query as server state. Cached, staleTime=15min, retry=0 on 401/403.
5. HARD ROUTE GUARDS: React Router v7 loaders / Next.js middleware intercept navigation and verify TanStack cache before render.
6. JWT CLAIMS: permissions[] array in JWT, short-lived access tokens (minutes) to bound revocation lag. No role strings in business logic.
7. RESOURCE SCOPING: Service layer checks ownership/team scoping AFTER permission check.
```

---

## 6. Integration with Other Skills

| Skill | Integration |
|-------|-------------|
| `enterprise-foundation` | Configuration pyramid for permission defaults |
| `security-enterprise` | JWT structure, token rotation, mTLS |
| `rest-api-enterprise` | RFC 7807 error responses for 403 |
| `spring-boot-3x-enterprise` | `@PreAuthorize` + MethodSecurityExpressionHandler |
| `nestjs-10x-enterprise` | `PermissionsGuard` + `@RequirePermissions` decorator — field name `permissions`, resource:action strings; this skill is authoritative if the two conflict |
| `react-19-enterprise` | `<Authorize>`, React Router v7 loaders, TanStack Query session |
| `react-18-enterprise` | Same patterns, use `useTransition` for non-blocking checks |
| `react-17-enterprise` | Debounced permission checks, manual batching |
| `react-16-enterprise` | HOC `withAuth` wrapper, Redux for permissions |

---

## 7. Code Review Checklist

- [ ] No role strings (`ADMIN`, `MANAGER`) in business logic
- [ ] All permissions use `resource:action` format
- [ ] Backend: `@PreAuthorize` / `assertPermission()` at **service layer**
- [ ] Frontend: `<Authorize permission="x">` for all conditional UI
- [ ] TanStack Query manages `permissions[]` with `staleTime: 15min`, invalidated on any `403`
- [ ] Route loaders/middleware verify TanStack cache before render
- [ ] JWT contains `permissions[]` claim (no roles in business logic); access-token `exp` kept short
- [ ] Resource ownership/team scoping checked after permission
- [ ] RFC 7807 `403` responses from backend
- [ ] `<Authorize>` has loading skeleton fallback
- [ ] Mutation reverts on 403 with toast notification
