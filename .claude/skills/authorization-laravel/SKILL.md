---
name: authorization-laravel
description: Laravel permission-based access control (PBAC) — resource:action permissions, Sanctum/Passport token abilities, Policy/Gate service-layer enforcement, route middleware guards, TanStack Query session state, React <Authorize> primitive. Composable with laravel-11x-enterprise, security-enterprise, rest-api-enterprise, react-19-enterprise, react-18-enterprise, react-17-enterprise, react-16-enterprise.
---

# Authorization Laravel — PBAC Standards

**Source:** Adapted from full-stack authorization best practices for the Laravel ecosystem (Policies, Gates, Form Requests, Sanctum/Passport). Composable with all enterprise skills.

---

## Core Philosophy: Permission-Based Access Control (PBAC)

| Concept | Standard |
|---------|----------|
| **Unit** | `resource:action` (e.g., `employee:read`, `leave:approve`, `report:export`) |
| **Backend** | Evaluates permissions at the **Policy/service layer** (not just route middleware) |
| **Frontend** | UI gating via `<Authorize permission="resource:action">` primitive |
| **Transport** | Sanctum token `abilities` / JWT `permissions` claim array (no role strings in business logic) |
| **State** | TanStack Query server state (not Context/Zustand) |
| **Storage** | `spatie/laravel-permission` (or equivalent) as the permission store, cached |

**LLM Guardrail:** Never write role-check logic (`if ($user->role === 'admin')` or `$user->hasRole('admin')` gating a business action). Always use `resource:action` permissions via `Gate`/`Policy`.

---

## 1. Permission Dictionary (Single Source of Truth)

### Definition File (PHP Enum, backed)
```php
<?php
// app/Enums/Permission.php — single source of truth, seeded into the DB

namespace App\Enums;

enum Permission: string
{
    // Employee domain
    case EmployeeRead = 'employee:read';
    case EmployeeWrite = 'employee:write';
    case EmployeeTerminate = 'employee:terminate';

    // Leave domain
    case LeaveRequestCreate = 'leave:request:create';
    case LeaveRequestReadOwn = 'leave:request:read:own';
    case LeaveRequestReadTeam = 'leave:request:read:team';
    case LeaveRequestApprove = 'leave:request:approve';
    case LeaveRequestRecall = 'leave:request:recall';

    // Balance domain
    case BalanceReadOwn = 'balance:read:own';
    case BalanceReadTeam = 'balance:read:team';
    case BalanceAdjust = 'balance:adjust';

    // Report domain
    case ReportView = 'report:view';
    case ReportExport = 'report:export';

    // Admin domain
    case SettingsManage = 'settings:manage';
    case UserManage = 'user:manage';
    case RoleManage = 'role:manage';

    public static function values(): array
    {
        return array_map(fn (self $p) => $p->value, self::cases());
    }
}
```

**Seeder** (`database/seeders/PermissionSeeder.php`) syncs `Permission::values()` into `spatie/laravel-permission`'s `permissions` table on every deploy, so the enum stays the single source of truth and the DB never drifts from code.

**LLM Guardrail:** Permission strings are the ONLY authorization primitive. All Policies, middleware, Form Requests, and token abilities use these exact enum-backed strings — never free-text strings typed inline.

---

## 2. Backend Enforcement

### 2.1 Token Abilities (Sanctum) / JWT Claims (Passport)

```php
// Sanctum — issuing a token scoped to the user's current permissions
$token = $user->createToken(
    'web-session',
    $user->getAllPermissions()->pluck('name')->toArray() // abilities = permissions
)->plainTextToken;
```

```json
// Passport/JWT-style payload if using a stateless JWT guard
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

**LLM Guardrail:** Sanctum `tokenCan()` / ability checks are a **coarse, transport-layer filter only**. They confirm the token was issued with that scope — they are never a substitute for the Policy check below, because abilities are cached at issue-time and can go stale if permissions change mid-session.

### 2.2 Service-Layer Enforcement via Policies (Backend-Agnostic Principle, Laravel Idiom)

**Principle:** Authorization happens in a **Policy class or an explicit `Gate::authorize()` call inside the service/action class**, not only in route middleware. This ensures security even when the action is invoked from:
- HTTP controllers
- Queued jobs / listeners
- Artisan commands
- Scheduled tasks
- Nova/Filament admin actions

#### Pattern: Policy Class (Primary Mechanism)
```php
<?php
// app/Policies/LeaveRequestPolicy.php

namespace App\Policies;

use App\Enums\Permission;
use App\Models\LeaveRequest;
use App\Models\User;

class LeaveRequestPolicy
{
    public function approve(User $user, LeaveRequest $request): bool
    {
        return $user->can(Permission::LeaveRequestApprove->value)
            && $this->sameCompany($user, $request)
            && $this->sameTeamOrAbove($user, $request);
    }

    public function readTeam(User $user, LeaveRequest $request): bool
    {
        return $user->can(Permission::LeaveRequestReadTeam->value)
            && $this->sameCompany($user, $request);
    }

    private function sameCompany(User $user, LeaveRequest $request): bool
    {
        return $user->company_id === $request->company_id;
    }

    private function sameTeamOrAbove(User $user, LeaveRequest $request): bool
    {
        return $user->managesTeam($request->employee->team_id);
    }
}
```

#### Pattern: Enforcement in the Action/Service Class
```php
<?php
// app/Actions/LeaveRequest/ApproveLeaveRequestAction.php

namespace App\Actions\LeaveRequest;

use App\Models\LeaveRequest;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

class ApproveLeaveRequestAction
{
    public function execute(User $actor, LeaveRequest $request): LeaveRequest
    {
        // Enforce at the action's entry point — not only in the controller.
        Gate::forUser($actor)->authorize('approve', $request);

        $request->approve($actor);
        $request->save();

        return $request;
    }
}
```

```php
<?php
// app/Http/Controllers/LeaveRequestController.php
// Controller stays thin: delegates to the action, which is where the real check lives.

class LeaveRequestController extends Controller
{
    public function approve(LeaveRequest $leaveRequest, ApproveLeaveRequestAction $action)
    {
        $action->execute($request->user(), $leaveRequest);

        return response()->json(status: 204);
    }
}
```

**LLM Guardrail:**
- ✅ Enforce via `Policy` + `Gate::authorize()` inside the Action/Service class (use-case entry point)
- ✅ Controllers may *also* call `$this->authorize()` for early rejection, but that is a UX shortcut, not the source of truth
- ✅ Never rely solely on route `middleware('can:...')` — it doesn't run for jobs, commands, or nested service calls
- ✅ Never leak `Gate`/`Policy` calls into Eloquent models — keep them in Policies and Actions

### 2.3 Route Middleware (Coarse Filter, Not Source of Truth)
```php
// routes/api.php
Route::middleware(['auth:sanctum', 'ability:leave:request:approve'])
    ->post('/leave-requests/{leaveRequest}/approve', [LeaveRequestController::class, 'approve']);
```

This rejects obviously unauthorized tokens early (cheap, no DB hit), but the `Policy` check in §2.2 is what actually protects the data.

### 2.4 Resource-Level Authorization (Ownership/Team Scoping)

Scoping is folded **into the Policy itself** (see `sameCompany`/`sameTeamOrAbove` above) rather than checked as a separate step — this prevents the common bug where a permission check passes but the scoping check is forgotten in one of several call sites.

```php
// Global query scoping for multi-tenant safety — belt-and-braces alongside Policies
class LeaveRequest extends Model
{
    protected static function booted(): void
    {
        static::addGlobalScope('company', function (Builder $builder) {
            if ($user = auth()->user()) {
                $builder->where('company_id', $user->company_id);
            }
        });
    }
}
```

---

## 3. Frontend Architecture (React 19/18/17/16, Vue, etc.)

*(Unchanged from the framework-agnostic pattern — Laravel is a pure API backend here.)*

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
      // Laravel: GET /api/v1/auth/me returns the Sanctum user + their permission names
      const response = await authClient.get('/api/v1/auth/me');
      return {
        user: response.data.user,
        permissions: response.data.permissions as Permission[],
        isAuthenticated: true,
      };
    },
    staleTime: 5 * 60 * 1000, // 5 min — shorter than before; see §5 on stale-permission risk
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
}

export const Authorize = ({ permission, children, fallback = null }: AuthorizeProps) => {
  const { permissions, isLoading } = useContext(AuthSessionContext);

  if (isLoading) {
    return <Skeleton variant="rectangular" className="h-full w-full" />;
  }

  return permissions.includes(permission) ? <>{children}</> : <>{fallback}</>;
};

// Usage
<Authorize permission={Permission.LEAVE_REQUEST_APPROVE} fallback={<LockedBadge />}>
  <ApproveButton onClick={handleApprove} />
</Authorize>
```

### 3.3 Route Guards (React Router v7 / Next.js)
```typescript
// routes/leave-requests/_layout.tsx
export const loader = async () => {
  const session = queryClient.getQueryData<AuthSession>(['auth', 'session']);

  if (!session?.permissions.includes(Permission.LEAVE_REQUEST_READ_TEAM)) {
    throw new Response('Forbidden', { status: 403 });
  }

  await queryClient.prefetchQuery({
    queryKey: ['leave-requests', 'team'],
    queryFn: () => api.getTeamLeaveRequests(),
  });

  return null;
};
```

---

## 4. Decision Matrix

| Layer | Technology | Responsibility | Failure Resolution |
|-------|------------|----------------|-------------------|
| **Backend Action/Service** | `Gate::authorize()` inside a Policy | Absolute source of truth | Throws `AuthorizationException` → `403` JSON (RFC 7807) |
| **Backend Route** | `middleware('ability:...')` | Cheap early rejection | `401` / `403` |
| **Frontend Router** | React Router `loader` / Next.js middleware | Hard navigation boundary | Throws `Response(403)` → ErrorBoundary |
| **Frontend Data** | TanStack Query `useMutation` | Optimistic UI + safe revert | Reverts cache, shows toast |
| **Frontend UI** | `<Authorize permission="x">` | Conditional render (hide/disable) | Renders `fallback` or `null` |

---

## 5. Better Authorization Practices (Hardening on Top of the Base Pattern)

1. **Fail closed on `Gate::before`.** Only use `Gate::before()` for a break-glass super-admin bypass, and log every time it fires (`Log::warning('gate.before.superadmin_bypass', ...)`). Never use it as a general shortcut — it silently skips every Policy check.
2. **Cache permissions per-request, invalidate on write.** `spatie/laravel-permission` caches its permission map; explicitly call `app()[PermissionRegistrar::class]->forgetCachedPermissions()` inside any transaction that mutates a user's roles/permissions, and invalidate the frontend's TanStack `['auth','session']` query key from the same mutation's `onSuccess`.
3. **Revoke tokens on permission change, don't just re-issue.** If a user's permissions are downgraded mid-session, revoke existing Sanctum tokens (`$user->tokens()->delete()`) rather than relying on the client to refetch — a stale token's cached abilities are a live privilege-escalation window until it expires.
4. **Centralize the 403 shape.** Register a handler in `bootstrap/app.php` (`->withExceptions()`) that converts `AuthorizationException` into RFC 7807 `application/problem+json` uniformly, so the frontend never has to special-case Laravel's default 403 HTML/JSON.
5. **Test the negative case, not just the positive.** Every Policy method needs a Pest/PHPUnit test asserting the **denied** path (`$this->actingAs($userWithoutPermission)->postJson(...)->assertForbidden()`), not just that the authorized user succeeds — permission checks regress silently otherwise.
6. **Never trust `company_id`/tenant scoping from the request payload.** Always derive it from the authenticated user (`$request->user()->company_id`), and enforce it via the Eloquent global scope in §2.4 *in addition to* the Policy check, so a bug in one layer doesn't fully compromise tenant isolation.
7. **Audit sensitive actions.** Wrap `approve`, `terminate`, `adjust`, `export` actions in a lightweight audit log (actor, permission checked, resource id, result) — this is cheap in an Action class since the check and the business logic already sit together.
8. **Rate-limit destructive/sensitive endpoints** (`report:export`, `employee:terminate`, `balance:adjust`) independently of general API throttling — a compromised-but-authorized token shouldn't be able to exfiltrate or damage data at unlimited speed.
9. **Don't gate on `Form Request::authorize()` alone.** It's convenient (`return $this->user()->can('leave:request:approve')`) but runs before route-model binding resolves nested resource ownership in some cases — pair it with the Policy call in the Action for resource-scoped checks, and reserve `FormRequest::authorize()` for the simple "does this user have this permission at all" case.

---

## 6. LLM Guardrails (Copy into Prompt)

```text
[SYSTEM MANDATE: LARAVEL FULL-STACK PBAC AUTHORIZATION]
1. PERMISSIONS ONLY: Use resource:action strings (employee:read, leave:approve) from the Permission enum. Never role strings (admin, manager) in business logic.
2. BACKEND TRUTH: Enforce via Policy + Gate::authorize() inside the Action/Service class. Route middleware ability checks are a cheap early filter only, never the source of truth.
3. FRONTEND GATING: All visual gating via <Authorize permission="resource:action"> primitive. No raw permission checks in JSX.
4. SESSION STATE: User permissions managed by TanStack Query as server state, staleTime<=5min, retry=0 on 401/403, invalidated on any permission-mutating action.
5. HARD ROUTE GUARDS: React Router v7 loaders / Next.js middleware intercept navigation and verify TanStack cache before render.
6. TOKEN ABILITIES: Sanctum abilities / JWT permissions[] mirror the Policy's permission checks; abilities are a transport-layer filter, not a replacement for Gate::authorize().
7. RESOURCE SCOPING: Policy methods check ownership/team/tenant scoping INSIDE the same method as the permission check, plus an Eloquent global scope as defense-in-depth.
8. NEGATIVE TESTS REQUIRED: Every Policy method has a test asserting the denied path returns 403.
9. Gate::before() is reserved for an explicitly logged super-admin bypass — never a general convenience.
```

---

## 7. Integration with Other Skills

| Skill | Integration |
|-------|-------------|
| `laravel-11x-enterprise` | Service container conventions, Action-class structure, config pyramid |
| `security-enterprise` | Sanctum/Passport token structure, rotation, mTLS at the edge |
| `rest-api-enterprise` | RFC 7807 error responses for 403 |
| `react-19-enterprise` | `<Authorize>`, React Router v7 loaders, TanStack Query session |
| `react-18-enterprise` | Same patterns, use `useTransition` for non-blocking checks |
| `react-17-enterprise` | Debounced permission checks, manual batching |
| `react-16-enterprise` | HOC `withAuth` wrapper, Redux for permissions |

---

## 8. Code Review Checklist

- [ ] No role strings (`admin`, `manager`) in business logic
- [ ] All permissions use `resource:action` format, sourced from the `Permission` enum
- [ ] Backend: `Gate::authorize()` / Policy call at the **Action/Service layer**, not just controller or route middleware
- [ ] Every Policy method scopes ownership/team/tenant *inside* the same method as the permission check
- [ ] Eloquent global scope enforces tenant isolation as defense-in-depth
- [ ] Frontend: `<Authorize permission="x">` for all conditional UI
- [ ] TanStack Query manages `permissions[]` with `staleTime <= 5min`, invalidated on permission-mutating actions
- [ ] Route loaders/middleware verify TanStack cache before render
- [ ] Sanctum tokens are revoked (not just left to expire) when permissions are downgraded
- [ ] `Gate::before()` usage, if any, is logged and limited to super-admin break-glass
- [ ] Negative-path tests exist for every Policy method (`assertForbidden()`)
- [ ] Sensitive actions (`terminate`, `adjust`, `export`) are audit-logged and independently rate-limited
- [ ] RFC 7807 `403` responses from a centralized exception handler
- [ ] `<Authorize>` has a loading skeleton fallback
- [ ] Mutation reverts on 403 with toast notification
