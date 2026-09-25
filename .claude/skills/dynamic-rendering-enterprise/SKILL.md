---
name: dynamic-rendering-enterprise
description: Dynamic component rendering & composition — permission-driven visibility, component registry/factory, plugin architecture, dynamic form rendering (JSON Schema), feature flag integration, dynamic route registration, dashboard/widget composition. Frontend-agnostic with React 18/19 examples. Composable with authorization-enterprise, role-management-enterprise, react-19-enterprise, react-18-enterprise.
---

# Dynamic Rendering Enterprise — Permission-Driven Component Composition

**Source:** Enterprise patterns for runtime component composition, dynamic rendering, and plugin-based frontend architecture.

---

## Core Philosophy: Decouple "What to Render" from "How to Render"

| Concept | Standard |
|---------|----------|
| **Registry** | Centralized map of component keys → component factories |
| **Resolution** | Resolve component at runtime based on permission, role, feature flag, or context |
| **Composition** | Layouts defined as configurable slot arrays, not hardcoded imports |
| **Lazy Load** | All dynamic components use `React.lazy()` / dynamic `import()` |
| **Fallback** | Every dynamic slot has a defined fallback (null, skeleton, placeholder) |
| **Schema** | Complex dynamic forms use JSON Schema (react-jsonschema-form / RJSF) |

**LLM Guardrail:** Never hardcode component visibility logic in JSX (no `{role === 'ADMIN' && <AdminPanel/>}`). Use registry + permission resolution instead.

---

## 1. Component Registry Architecture

### 1.1 Registry Definition

```typescript
// core/dynamic/component-registry.ts
import { ComponentType, lazy } from 'react';

export interface ComponentRegistration {
  key: string;                      // unique identifier, e.g., 'dashboard.revenue-chart'
  label: string;                    // human-readable name
  category: string;                 // grouping for admin UIs
  component: () => Promise<{ default: ComponentType<any> }>;  // lazy loader
  permissions?: string[];           // required permissions (any match)
  roles?: string[];                 // required roles (any match)
  featureFlag?: string;             // feature flag key
  fallback?: ComponentType<any>;    // fallback component
  loadingFallback?: ComponentType<any>; // loading skeleton
  metadata?: Record<string, unknown>;  // arbitrary config
}

class ComponentRegistry {
  private items = new Map<string, ComponentRegistration>();
  private loaded = new Map<string, ComponentType<any>>();

  register(registration: ComponentRegistration): void {
    if (this.items.has(registration.key)) {
      throw new Error(`Component already registered: ${registration.key}`);
    }
    this.items.set(registration.key, registration);
  }

  registerBatch(registrations: ComponentRegistration[]): void {
    for (const reg of registrations) this.register(reg);
  }

  getRegistration(key: string): ComponentRegistration | undefined {
    return this.items.get(key);
  }

  getComponent(key: string): ComponentType<any> | undefined {
    return this.loaded.get(key);
  }

  async load(key: string): Promise<ComponentType<any> | null> {
    if (this.loaded.has(key)) return this.loaded.get(key)!;

    const reg = this.items.get(key);
    if (!reg) return null;

    try {
      const module = await reg.component();
      this.loaded.set(key, module.default);
      return module.default;
    } catch {
      return reg.fallback ?? null;
    }
  }

  getAccessibleKeys(context: AccessContext): string[] {
    return [...this.items.values()]
      .filter(reg => isAccessible(reg, context))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(reg => reg.key);
  }
}

export const componentRegistry = new ComponentRegistry();
```

### 1.2 Access Context

```typescript
// core/dynamic/access-context.ts
interface AccessContext {
  permissions: Set<string>;
  roles: string[];
  featureFlags: Record<string, boolean>;
  tenantId: string;
  userId: string;
}

function isAccessible(
  registration: ComponentRegistration,
  context: AccessContext,
): boolean {
  // Check permissions
  if (registration.permissions?.length) {
    const hasPermission = registration.permissions.some(p => context.permissions.has(p));
    if (!hasPermission) return false;
  }

  // Check roles
  if (registration.roles?.length) {
    const hasRole = registration.roles.some(r => context.roles.includes(r));
    if (!hasRole) return false;
  }

  // Check feature flag
  if (registration.featureFlag) {
    if (!context.featureFlags[registration.featureFlag]) return false;
  }

  return true;
}
```

---

## 2. Dynamic Component Resolution

### 2.1 `<DynamicComponent>` Primitive

```tsx
// components/dynamic/DynamicComponent.tsx
interface DynamicComponentProps {
  componentKey: string;
  context: AccessContext;
  fallback?: ReactNode;
  loadingFallback?: ReactNode;
  componentProps?: Record<string, unknown>;
}

export const DynamicComponent = ({
  componentKey,
  context,
  fallback = null,
  loadingFallback = <Skeleton />,
  componentProps = {},
}: DynamicComponentProps) => {
  const reg = componentRegistry.getRegistration(componentKey);

  // Check access
  if (!reg || !isAccessible(reg, context)) {
    return <>{fallback}</>;
  }

  const Component = lazy(reg.component);

  return (
    <Suspense fallback={loadingFallback ?? reg.loadingFallback ?? <Skeleton />}>
      <Component {...componentProps} />
    </Suspense>
  );
};

// Usage
<DynamicComponent
  componentKey="dashboard.revenue-chart"
  context={accessContext}
  componentProps={{ dateRange, teamId }}
/>
```

### 2.2 Permission-Aware Wrapper (Composable with authorization-enterprise)

```tsx
// components/dynamic/PermissionGate.tsx
interface PermissionGateProps {
  permission?: string;
  permissions?: string[];
  requireAll?: boolean;
  role?: string;
  featureFlag?: string;
  fallback?: ReactNode;
  children: ReactNode;
}

export const PermissionGate = ({
  permission,
  permissions = [],
  requireAll = false,
  role,
  featureFlag,
  fallback = null,
  children,
}: PermissionGateProps) => {
  const ctx = useAccessContext();

  if (permission && !ctx.permissions.has(permission)) return <>{fallback}</>;
  if (permissions.length) {
    const has = requireAll
      ? permissions.every(p => ctx.permissions.has(p))
      : permissions.some(p => ctx.permissions.has(p));
    if (!has) return <>{fallback}</>;
  }
  if (role && !ctx.roles.includes(role)) return <>{fallback}</>;
  if (featureFlag && !ctx.featureFlags[featureFlag]) return <>{fallback}</>;

  return <>{children}</>;
};
```

---

## 3. Dynamic Slot Composition (Layout as Config)

### 3.1 Slot-Based Layout Definition

```typescript
// core/dynamic/slot-layout.ts
interface SlotDefinition {
  id: string;
  componentKey: string;
  width?: 1 | 2 | 3 | 4 | 6 | 12;  // grid columns
  order?: number;
  metadata?: Record<string, unknown>;
  permissions?: string[];
  roles?: string[];
  featureFlag?: string;
}

interface SlotLayout {
  id: string;
  slots: SlotDefinition[];
  // Layout can be fetched from backend per user/role/tenant
}

// Example dashboard layout (fetched from API)
const dashboardLayout: SlotLayout = {
  id: 'dashboard-default',
  slots: [
    { id: 'header-stats', componentKey: 'dashboard.stat-cards', width: 12, order: 0 },
    { id: 'revenue-chart', componentKey: 'dashboard.revenue-chart', width: 8, order: 1,
      permissions: ['report:view'], roles: ['manager', 'admin'] },
    { id: 'pending-approvals', componentKey: 'dashboard.pending-approvals', width: 4, order: 2,
      permissions: ['leave:approve'] },
    { id: 'team-activity', componentKey: 'dashboard.team-activity', width: 6, order: 3,
      permissions: ['employee:read:team'], featureFlag: 'team-activity-feed' },
    { id: 'quick-actions', componentKey: 'dashboard.quick-actions', width: 6, order: 4 },
  ],
};
```

### 3.2 Slot Renderer

```tsx
// components/dynamic/SlotLayout.tsx
interface SlotLayoutProps {
  layout: SlotLayout;
  context: AccessContext;
}

export const SlotLayout = ({ layout, context }: SlotLayoutProps) => {
  const accessibleSlots = layout.slots
    .filter(slot => isAccessible(
      { key: slot.componentKey, permissions: slot.permissions, roles: slot.roles, featureFlag: slot.featureFlag, component: async () => ({ default: () => null }) },
      context,
    ))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <Grid container spacing={2}>
      {accessibleSlots.map(slot => (
        <Grid item xs={12} md={slot.width ?? 6} key={slot.id}>
          <DynamicComponent
            componentKey={slot.componentKey}
            context={context}
            componentProps={slot.metadata}
          />
        </Grid>
      ))}
    </Grid>
  );
};
```

---

## 4. Dynamic Form Rendering (JSON Schema)

### 4.1 Schema-Driven Forms

```typescript
// core/dynamic/form-schema.ts
// Uses JSON Schema + UI Schema for dynamic form generation

interface FormDefinition {
  schema: JSONSchema7;            // data schema (required, types, formats)
  uiSchema: Record<string, any>;  // UI hints (widgets, order, visibility)
  permissions?: Record<string, string[]>; // field-level permissions
  formData?: Record<string, unknown>;
}

// Backend returns form definition based on role/permissions
// POST /api/v1/forms/leave-request
// Response includes schema + uiSchema, where fields are filtered by permissions

// Example: Leave request form varies by role
const leaveForm: FormDefinition = {
  schema: {
    type: 'object',
    required: ['type', 'startDate', 'endDate'],
    properties: {
      type: { type: 'string', enum: ['annual', 'sick', 'personal'], title: 'Leave Type' },
      startDate: { type: 'string', format: 'date', title: 'Start Date' },
      endDate: { type: 'string', format: 'date', title: 'End Date' },
      reason: { type: 'string', title: 'Reason' },
      delegateTo: { type: 'string', title: 'Delegate To' },
      urgent: { type: 'boolean', title: 'Urgent' },
      attachment: { type: 'string', format: 'data-url', title: 'Attachment' },
      costCenter: { type: 'string', title: 'Cost Center' }, // only managers see this
    },
  },
  uiSchema: {
    type: 'VerticalLayout',
    elements: [
      { type: 'Control', scope: '#/properties/type' },
      { type: 'Control', scope: '#/properties/startDate' },
      { type: 'Control', scope: '#/properties/endDate' },
      { type: 'Control', scope: '#/properties/reason', options: { multiLine: true } },
      { type: 'Control', scope: '#/properties/delegateTo' },
      { type: 'Control', scope: '#/properties/urgent' },
      { type: 'Control', scope: '#/properties/attachment' },
      { type: 'Control', scope: '#/properties/costCenter', rule: {
        effect: 'SHOW',
        condition: { scope: '#/properties/type', schema: { enum: ['sick', 'annual'] } },
      }},
    ],
  },
  permissions: {
    'costCenter': ['budget:view', 'role:manager'],
    'delegateTo': ['leave:delegate'],
  },
};
```

### 4.2 Dynamic Form Component

```tsx
// components/dynamic/DynamicForm.tsx
import Form from '@rjsf/core';
import validator from '@rjsf/validator-ajv8';

interface DynamicFormProps {
  formKey: string;      // resolves to form definition from backend
  context: AccessContext;
  onSubmit: (data: Record<string, unknown>) => void;
  initialData?: Record<string, unknown>;
}

export const DynamicForm = ({ formKey, context, onSubmit, initialData }: DynamicFormProps) => {
  const { data: formDef, isLoading } = useQuery({
    queryKey: ['form-definition', formKey, context.tenantId],
    queryFn: () => api.getFormDefinition(formKey, context),
    staleTime: 30 * 60 * 1000,  // forms change infrequently
  });

  // Filter form by permissions
  const filteredSchema = useMemo(() => {
    if (!formDef) return null;
    return filterSchemaByPermissions(formDef.schema, formDef.permissions, context);
  }, [formDef, context]);

  if (isLoading) return <FormSkeleton />;

  return (
    <Form
      schema={filteredSchema!}
      uiSchema={formDef.uiSchema}
      validator={validator}
      formData={initialData ?? formDef.formData}
      onSubmit={({ formData }) => onSubmit(formData)}
    >
      <SubmitButton />
    </Form>
  );
};
```

---

## 5. Dynamic Route Registration

### 5.1 Route Registry

```typescript
// core/dynamic/route-registry.ts
interface DynamicRoute {
  path: string;
  componentKey: string;
  permissions?: string[];
  roles?: string[];
  featureFlag?: string;
  navigationLabel?: string;      // for sidebar/menu generation
  navigationIcon?: string;
  parentPath?: string;           // for nested routes
  order?: number;
  metadata?: Record<string, unknown>;
}

class RouteRegistry {
  private routes = new Map<string, DynamicRoute>();

  register(route: DynamicRoute): void {
    this.routes.set(route.path, route);
  }

  getAccessibleRoutes(context: AccessContext): DynamicRoute[] {
    return [...this.routes.values()]
      .filter(r => !r.permissions?.length || r.permissions.some(p => context.permissions.has(p)))
      .filter(r => !r.roles?.length || r.roles.some(role => context.roles.includes(role)))
      .filter(r => !r.featureFlag || context.featureFlags[r.featureFlag])
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  generateNavigation(context: AccessContext): NavItem[] {
    return this.getAccessibleRoutes(context)
      .filter(r => r.navigationLabel)
      .map(r => ({
        label: r.navigationLabel!,
        icon: r.navigationIcon,
        path: r.path,
        children: this.getChildRoutes(r.path, context),
      }));
  }
}

// Dynamic route generation in router setup
function createDynamicRoutes(context: AccessContext) {
  const accessibleRoutes = routeRegistry.getAccessibleRoutes(context);

  return accessibleRoutes.map(route => ({
    path: route.path,
    element: (
      <Suspense fallback={<RouteSkeleton />}>
        <DynamicComponent componentKey={route.componentKey} context={context} />
      </Suspense>
    ),
  }));
}

// Usage with React Router
const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      ...createDynamicRoutes(accessContext),
      { path: '*', element: <NotFound /> },
    ],
  },
]);
```

### 5.2 Dynamic Navigation Menu

```tsx
// components/dynamic/DynamicNavigation.tsx
interface DynamicNavigationProps {
  context: AccessContext;
}

export const DynamicNavigation = ({ context }: DynamicNavigationProps) => {
  const navItems = routeRegistry.getAccessibleRoutes(context)
    .filter(r => r.navigationLabel)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <Menu>
      {navItems.map(item => (
        <MenuItem key={item.path}>
          {item.navigationIcon && <Icon name={item.navigationIcon} />}
          <NavLink to={item.path}>{item.navigationLabel}</NavLink>
        </MenuItem>
      ))}
      {/* Admin section — only visible to admins */}
      {context.permissions.has('role:manage') && (
        <MenuDivider />
        <MenuGroup label="Administration">
          <MenuItem icon="Settings" to="/admin/roles">
            <PermissionGate permission="role:manage">
              Role Management
            </PermissionGate>
          </MenuItem>
          <MenuItem icon="Users" to="/admin/users">
            <PermissionGate permission="user:manage">
              User Management
            </PermissionGate>
          </MenuItem>
        </MenuGroup>
      )}
    </Menu>
  );
};
```

---

## 6. Plugin Architecture

### 6.1 Plugin Interface

```typescript
// core/dynamic/plugin.ts
interface Plugin {
  id: string;
  name: string;
  version: string;
  dependencies?: string[];

  // Registration hooks
  registerComponents(registry: ComponentRegistry): void;
  registerRoutes(registry: RouteRegistry): void;
  registerFormDefinitions(formRegistry: FormRegistry): void;

  // Lifecycle
  onActivate?: (context: PluginContext) => Promise<void>;
  onDeactivate?: () => Promise<void>;

  // Extension points
  hooks?: Record<string, PluginHook>;
}

interface PluginContext {
  tenantId: string;
  userId: string;
  api: PluginAPI;  // restricted API surface
}

interface PluginAPI {
  queryClient: QueryClient;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  notify: (message: string, severity: 'info' | 'error' | 'success') => void;
}
```

### 6.2 Plugin Loader

```typescript
// core/dynamic/plugin-loader.ts
class PluginLoader {
  private plugins = new Map<string, Plugin>();
  private activePlugins = new Set<string>();

  async loadPlugin(plugin: Plugin): Promise<void> {
    // Validate dependencies
    if (plugin.dependencies) {
      for (const dep of plugin.dependencies) {
        if (!this.plugins.has(dep)) {
          throw new Error(`Missing dependency: ${dep} for plugin ${plugin.id}`);
        }
      }
    }

    this.plugins.set(plugin.id, plugin);

    // Auto-register components, routes, forms
    plugin.registerComponents(componentRegistry);
    plugin.registerRoutes(routeRegistry);
  }

  async activatePlugin(id: string, context: PluginContext): Promise<void> {
    const plugin = this.plugins.get(id);
    if (!plugin) throw new Error(`Plugin not found: ${id}`);

    if (plugin.onActivate) {
      await plugin.onActivate(context);
    }
    this.activePlugins.add(id);
  }

  async deactivatePlugin(id: string): Promise<void> {
    const plugin = this.plugins.get(id);
    if (plugin?.onDeactivate) {
      await plugin.onDeactivate();
    }
    this.activePlugins.delete(id);
  }
}
```

### 6.3 Plugin Example

```typescript
// plugins/biometric-auth.plugin.ts
export const biometricAuthPlugin: Plugin = {
  id: 'biometric-auth',
  name: 'Biometric Authentication',
  version: '1.0.0',
  dependencies: ['core-auth'],

  registerComponents(registry) {
    registry.register({
      key: 'auth.biometric-enroll',
      label: 'Biometric Enrollment',
      category: 'Authentication',
      component: () => import('./components/BiometricEnroll'),
      permissions: ['auth:biometric:enroll'],
      featureFlag: 'biometric-auth',
    });
  },

  registerRoutes(registry) {
    registry.register({
      path: '/settings/biometric',
      componentKey: 'auth.biometric-enroll',
      featureFlag: 'biometric-auth',
      navigationLabel: 'Biometric Setup',
      order: 50,
    });
  },

  registerFormDefinitions(formRegistry) {
    formRegistry.register('auth.biometric-config', {
      schema: { ... },
      uiSchema: { ... },
    });
  },

  async onActivate(context) {
    // Check device capability
    const available = await context.api.fetch('/api/v1/auth/biometric/check');
    if (!available.ok) throw new Error('Biometric not available');
  },
};
```

---

## 7. Feature Flag Integration

```typescript
// core/dynamic/feature-flags.ts
interface FeatureFlagDefinition {
  key: string;
  label: string;
  description: string;
  defaultEnabled: boolean;
  // Rollout strategy
  rollout?: {
    type: 'percentage' | 'user-ids' | 'tenant-ids' | 'custom';
    value: number | string[];
  };
}

class FeatureFlagManager {
  private flags = new Map<string, boolean>();
  private definitions = new Map<string, FeatureFlagDefinition>();

  async initialize(tenantId: string): Promise<void> {
    // Fetch flags from backend
    const flags = await api.getFeatureFlags(tenantId);
    for (const [key, enabled] of Object.entries(flags)) {
      this.flags.set(key, enabled as boolean);
    }
  }

  isEnabled(key: string): boolean {
    return this.flags.get(key) ?? this.definitions.get(key)?.defaultEnabled ?? false;
  }

  getContext(): Record<string, boolean> {
    return Object.fromEntries(this.flags);
  }
}

// Integration with component registry
registry.register({
  key: 'dashboard.ai-insights',
  label: 'AI Insights Panel',
  category: 'Dashboard',
  component: () => import('./widgets/AIInsights'),
  featureFlag: 'ai-insights',  // resolves via FeatureFlagManager
});

// Admin UI to toggle flags
<FeatureFlagToggle
  flagKey="ai-insights"
  label="AI-Powered Insights"
  description="Enable machine learning insights on dashboard"
  enabled={featureFlags.isEnabled('ai-insights')}
  onToggle={(enabled) => featureFlags.set('ai-insights', enabled)}
/>
```

---

## 8. Dashboard Widget Composition

### 8.1 Widget Registration

```typescript
// widgets/dashboard-widgets.ts
// Register all available widgets at app startup
function registerDashboardWidgets() {
  componentRegistry.registerBatch([
    {
      key: 'dashboard.stat-cards',
      label: 'Statistics Cards',
      category: 'Dashboard',
      component: () => import('./widgets/StatCards'),
      permissions: ['dashboard:view'],
    },
    {
      key: 'dashboard.revenue-chart',
      label: 'Revenue Chart',
      category: 'Dashboard',
      component: () => import('./widgets/RevenueChart'),
      permissions: ['report:view'],
      loadingFallback: () => <ChartSkeleton />,
    },
    {
      key: 'dashboard.pending-approvals',
      label: 'Pending Approvals',
      category: 'Dashboard',
      component: () => import('./widgets/PendingApprovals'),
      permissions: ['leave:approve'],
    },
    {
      key: 'dashboard.team-activity',
      label: 'Team Activity Feed',
      category: 'Dashboard',
      component: () => import('./widgets/TeamActivity'),
      permissions: ['employee:read:team'],
      featureFlag: 'team-activity-feed',
    },
  ]);
}
```

### 8.2 User-Customizable Dashboard (Drag & Drop)

```tsx
// pages/DashboardPage.tsx
export const DashboardPage = () => {
  const context = useAccessContext();
  const { data: userLayout } = useQuery({
    queryKey: ['dashboard-layout', context.userId],
    queryFn: () => api.getUserDashboardLayout(context.userId),
  });

  const saveLayout = useMutation({
    mutationFn: (layout: SlotLayout) => api.saveUserDashboardLayout(context.userId, layout),
  });

  // Available widgets user can add
  const availableWidgets = componentRegistry
    .getAccessibleKeys(context)
    .filter(key => key.startsWith('dashboard.'));

  return (
    <DashboardContainer>
      <DashboardToolbar
        widgetPalette={availableWidgets}
        onAddWidget={(key) => {
          const newSlot = { id: uuid(), componentKey: key, width: 6, order: layout.slots.length };
          saveLayout.mutate({ ...layout, slots: [...layout.slots, newSlot] });
        }}
      />
      <DroppableDashboard>
        <SlotLayout layout={userLayout} context={context} />
      </DroppableDashboard>
    </DashboardContainer>
  );
};
```

---

## 9. Performance Considerations

| Concern | Solution |
|---------|----------|
| Bundle size | Each dynamic component is a separate chunk via `React.lazy()` + dynamic `import()` |
| Loading state | `Suspense` with skeleton per slot (not one giant spinner) |
| Registry size | Registry is JSON config, components loaded on demand |
| Layout re-fetch | Cache layout + component definitions with long `staleTime` |
| Permission checks | Memoized `accessContext` via `useMemo` / `context` |
| Flash of empty slots | Server-side render skeleton grid, hydrate with real components |

```typescript
// Bundle optimization: group related components
const dashboardChunks = {
  'dashboard.stat-cards': () => import('./widgets/StatCards'),
  'dashboard.revenue-chart': () => import('./widgets/RevenueChart'),
  'dashboard.pending-approvals': () => import('./widgets/PendingApprovals'),
  'dashboard.team-activity': () => import('./widgets/TeamActivity'),
};

// Chunk naming for debugging
const chunkName = key.replace(/[^a-zA-Z0-9]/g, '_');
const Component = lazy(() =>
  dashboardChunks[key]().then(module => {
    module.default.displayName = `DynamicComponent(${key})`;
    return module;
  })
);
```

---

## 10. Integration with Other Skills

| Skill | Integration |
|-------|-------------|
| `authorization-enterprise` | `<Authorize>` primitive + `permissions` context consumed by `PermissionGate` |
| `role-management-enterprise` | Role-based component visibility, admin UIs for registering dynamic components |
| `react-19-enterprise` | `Suspense`, `use()`, `lazy()`, concurrent rendering for dynamic loads |
| `react-18-enterprise` | `Suspense`, `lazy()`, `useTransition` for non-blocking dynamic transitions |

### End-to-End Flow

```
Backend defines layout config (slots with componentKey + permissions)
        ↓
Frontend fetches layout + computes AccessContext (permissions + roles + featureFlags)
        ↓
ComponentRegistry filters accessible componentKeys
        ↓
SlotLayout renders accessible slots with DynamicComponent
        ↓
DynamicComponent lazy-loads the component chunk via React.lazy()
        ↓
Suspense shows skeleton until chunk loads
        ↓
Component renders with props, respecting permission-driven field visibility
```

---

## 11. Code Review Checklist

- [ ] No hardcoded `{role === 'X' && <Component>}` in JSX — use registry or PermissionGate
- [ ] All dynamic components use `React.lazy()` for code splitting
- [ ] ComponentRegistry key naming convention: `domain.component-name` (e.g., `dashboard.revenue-chart`)
- [ ] Every dynamic slot has a defined fallback (skeleton, placeholder, null)
- [ ] AccessContext is memoized and stable across renders
- [ ] Feature flags loaded at app startup, cached, and reactive
- [ ] Plugin dependencies validated before activation
- [ ] Dynamic form schemas filtered by permissions before rendering
- [ ] Route registry generates navigation menu automatically
- [ ] Layout definitions fetched from backend (not hardcoded)
- [ ] Dashboard supports user customization (add/remove/reorder widgets)
- [ ] Bundle chunks are named for debugging
- [ ] `staleTime` configured appropriately for layout/form definitions (15-30 min)
- [ ] Permission checks done at TWO levels: route-level (hard gate) + component-level (soft gate)
- [ ] Plugins have restricted API surface (no direct DOM, store, or router access)
