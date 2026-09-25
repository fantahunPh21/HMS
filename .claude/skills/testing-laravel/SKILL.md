---
name: testing-laravel
description: Laravel testing standards — test pyramid, Pest/PHPUnit, contract testing, property-based testing, mutation testing (Infection), Testcontainers/Docker-backed integration tests, CI/CD integration. Composable with authorization-laravel, laravel-11x-enterprise, rest-api-enterprise.
---

# Testing Laravel Standards

**Source:** Adapted from enterprise testing best practices for the Laravel/Pest ecosystem. Composable with all Laravel-stack enterprise skills.

---

## Test Pyramid (Enterprise Mapping)

| Layer | Scope | Tools | Speed | Coverage Target |
|-------|-------|-------|-------|-----------------|
| **Unit** | Business rules, value objects, calculators, Actions | Pest / PHPUnit + `pestphp/pest-plugin-arch` | < 100ms | 80%+ |
| **Integration** | Eloquent models/repositories, Policies, HTTP feature tests | Pest Feature tests + real DB (SQLite `:memory:` or Testcontainers Postgres) | < 10s | 70%+ |
| **Contract** | API contracts (producer/consumer) | Pact PHP / OpenAPI schema validation (`spectator`) | < 30s | 100% public APIs |
| **E2E** | Critical user journeys | Playwright / Cypress (against `php artisan serve` or Laravel Dusk) | < 5 min | 10 critical paths |
| **Performance** | Load, stress, soak | k6 / Gatling | N/A | Baseline + regression |
| **Security** | SAST/DAST/SCA | PHPStan/Larastan, OWASP ZAP, Trivy, `composer audit` | CI gate | Zero critical |

**LLM Guardrail:** Default to **Pest** syntax (`it()`/`test()`) over raw PHPUnit classes for new test suites — it's the modern Laravel convention and keeps Arrange/Act/Assert readable. Existing PHPUnit `TestCase` classes are fine to extend, not to rewrite wholesale.

---

## Unit Tests (Business Rules)

### Naming
```php
// tests/Unit/Leave/AnnualLeaveEntitlementCalculatorTest.php
it('returns 18 days given 5 years of service', function () {
    $result = (new AnnualLeaveEntitlementCalculator)->calculate(years: 5);

    expect($result)->toEqual(18);
});

it('throws InsufficientBalanceException when approving over the available balance', function () {
    $bucket = LeaveBalanceBucket::factory()->create(['current_year' => 2]);

    expect(fn () => $bucket->debit(5))
        ->toThrow(InsufficientBalanceException::class);
});
```

### Structure (AAA Pattern)
```php
it('reduces the current-year balance first when sufficient', function () {
    // Arrange
    $bucket = new LeaveBalanceBucket(current: 10, previous: 5, twoYearsAgo: 0);
    $days = 3;

    // Act
    $result = $bucket->debit($days);

    // Assert
    expect($result->fromCurrentYear())->toBe(3)
        ->and($bucket->currentYearBalance())->toBe(7);
});
```

### Test Data — Eloquent Model Factories (Laravel's Builder Pattern)
```php
<?php
// database/factories/LeaveRequestFactory.php

namespace Database\Factories;

use App\Enums\LeaveType;
use Illuminate\Database\Eloquent\Factories\Factory;

class LeaveRequestFactory extends Factory
{
    public function definition(): array
    {
        return [
            'type' => LeaveType::Annual,
            'start_date' => now()->addDay(),
            'end_date' => now()->addDays(5),
            'reason' => 'Vacation',
            'employee_id' => 1,
            'company_id' => 1,
        ];
    }

    public function ofType(LeaveType $type): static
    {
        return $this->state(fn () => ['type' => $type]);
    }

    public function starting(\DateTimeInterface $date): static
    {
        return $this->state(fn () => ['start_date' => $date]);
    }
}

// Usage — reads exactly like the builder-chain pattern from other stacks
$request = LeaveRequest::factory()->ofType(LeaveType::Sick)->starting(tomorrow())->create();
```

**LLM Guardrail:** Never hand-construct Eloquent models with raw `new Model([...])` + `save()` in tests. Always go through a Factory — it keeps required fields centralized and makes tenant/company scoping (`company_id`) impossible to forget.

---

## Integration Tests (Models, Policies, HTTP Feature Tests)

### Real Database — RefreshDatabase (SQLite in-memory, fast default)
```php
<?php
// tests/Feature/LeaveRequestRepositoryTest.php

use App\Models\LeaveRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('scopes results to the authenticated company only', function () {
    // Given
    $r1 = LeaveRequest::factory()->for(Company::factory(['id' => 1]))->create();
    LeaveRequest::factory()->for(Company::factory(['id' => 2]))->create(); // Different tenant

    // When
    $results = LeaveRequest::query()->where('company_id', 1)->get();

    // Then
    expect($results)->toHaveCount(1)
        ->and($results->first()->id)->toBe($r1->id);
});
```

### Testcontainers (Real Postgres, for parity-sensitive suites)
```php
<?php
// tests/Pest.php or a dedicated TestCase — use when SQLite semantics
// (JSON columns, window functions, FK behavior) diverge from production Postgres.

use Testcontainers\Container\PostgresContainer;

beforeAll(function () {
    $container = (new PostgresContainer('postgres:16'))
        ->withDatabase('lms_test')
        ->withUsername('test')
        ->withPassword('test')
        ->start();

    config([
        'database.connections.pgsql.host' => $container->getHost(),
        'database.connections.pgsql.port' => $container->getPort(5432),
    ]);
});
```

**LLM Guardrail:** SQLite `RefreshDatabase` is the default for speed. Reach for the Testcontainers Postgres suite specifically when testing behavior that differs between SQLite and Postgres (JSON operators, `FOR UPDATE` locking, enum columns, generated columns) — don't run the whole suite against a container by default, it's an unnecessary CI cost.

### HTTP Feature Test (Controller + Policy, End-to-End Within the App)
```php
<?php
// tests/Feature/LeaveRequestApprovalTest.php

use App\Models\LeaveRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('returns 201 when creating a leave request with permission', function () {
    // Given
    $user = User::factory()->withPermission('leave:request:create')->create();

    // When / Then
    $this->actingAs($user)
        ->postJson('/api/v1/leave-requests', validPayload())
        ->assertCreated()
        ->assertJsonPath('data.id', fn ($id) => $id !== null);
});

it('returns 403 when the actor lacks the approve permission', function () {
    // Given — the negative path is not optional, see testing-laravel §Code Review Checklist
    $user = User::factory()->create(); // no permissions
    $leaveRequest = LeaveRequest::factory()->create();

    // When / Then
    $this->actingAs($user)
        ->postJson("/api/v1/leave-requests/{$leaveRequest->id}/approve")
        ->assertForbidden();
});
```

---

## Contract Testing

### Consumer-Driven (Frontend → Backend, unchanged from framework-agnostic pattern)
```typescript
// employee-consumer.test.ts
import { pactWith } from '@pact-foundation/pact/vitest';

pactWith({ consumer: 'lms-frontend', provider: 'lms-backend' }, provider => {
  test('get leave balance summary', async () => {
    await provider.addInteraction({
      state: 'employee 123 has leave balances',
      uponReceiving: 'a request for balance summary',
      withRequest: {
        method: 'GET',
        path: '/api/v1/leave-balances/summary/123',
        headers: { 'Authorization': 'Bearer token' }
      },
      willRespondWith: {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
        body: {
          success: true,
          data: like({ annualRemaining: like(10), sickTotal: like(180), pendingRequests: like(2) })
        }
      }
    });

    const response = await fetch(provider.mockUrl + '/api/v1/leave-balances/summary/123', {
      headers: { 'Authorization': 'Bearer token' }
    });

    expect(response.ok).toBe(true);
  });
});
```

### Provider Verification — Two Options

**Option A: Pact PHP (full consumer-driven contract verification)**
```php
<?php
// tests/Contract/PactVerificationTest.php

use PhpPact\Standalone\ProviderVerifier\Verifier;
use PhpPact\Standalone\ProviderVerifier\VerifierConfig;

it('satisfies the lms-frontend pact', function () {
    $config = (new VerifierConfig())
        ->setProviderName('lms-backend')
        ->setProviderBaseUrl('http://localhost:8000')
        ->setPactBrokerBaseUrl('http://localhost:9292');

    expect((new Verifier($config))->verify())->toBeTrue();
});
```

**Option B: OpenAPI schema validation (lighter-weight, catches drift without a broker)**
```php
<?php
// tests/Feature/OpenApiContractTest.php — pestphp/pest-plugin-spectator or league/openapi-psr7-validator

it('response matches the OpenAPI schema for GET /leave-balances/summary/{id}', function () {
    Spectator::using('api-docs.yaml');

    $this->actingAs(User::factory()->create())
        ->getJson('/api/v1/leave-balances/summary/123')
        ->assertValidResponse(200);
});
```

**LLM Guardrail:** Prefer Option B (OpenAPI/Spectator) unless the org already runs a Pact Broker — it gives most of the drift-detection value with far less infrastructure, and the OpenAPI spec doubles as consumer-facing API documentation.

---

## Property-Based Testing (Business Rules)

```php
<?php
// Using pestphp/pest-plugin-faker + a simple property loop, or eris/php for full PBT

it('never decreases entitlement as years of service increases', function () {
    $calculator = new AnnualLeaveEntitlementCalculator();

    foreach (range(1, 49) as $years) {
        $entitlementNow = $calculator->calculate($years);
        $entitlementNext = $calculator->calculate($years + 1);

        expect($entitlementNext)->toBeGreaterThanOrEqual($entitlementNow);
    }
});
```

For true generative property-based testing (random input shrinking), use `giorgiosironi/eris`:
```php
<?php
use function Eris\Generator\choose;

it('entitlement is monotonic across the full valid range', function () {
    $this->forAll(choose(1, 49))
        ->then(function (int $years) {
            $calc = new AnnualLeaveEntitlementCalculator();
            expect($calc->calculate($years + 1))->toBeGreaterThanOrEqual($calc->calculate($years));
        });
});
```

---

## Mutation Testing (Infection PHP)

```json
// infection.json5
{
    "source": {
        "directories": ["app/Actions", "app/Services", "app/Support"]
    },
    "logs": {
        "text": "storage/infection/infection.log",
        "summary": "storage/infection/summary.log"
    },
    "mutators": {
        "@default": true
    },
    "minMsi": 80,
    "minCoveredMsi": 85
}
```

```bash
composer require --dev infection/infection
vendor/bin/infection --threads=4 --min-msi=80 --min-covered-msi=85
```

**Goal:** Kill ≥ 80% of mutants in `app/Actions` and `app/Services` — proves the tests assert *behavior*, not just call the code. Scope Infection to business-logic directories only; running it against controllers/DTOs wastes CI time for little signal.

---

## Test Data Management

### Factories + Seeders (Laravel's Native Fixture Mechanism)
```php
<?php
// database/seeders/TestLeaveRequestSeeder.php — used only in local/test environments

class TestLeaveRequestSeeder extends Seeder
{
    public function run(): void
    {
        LeaveRequest::factory()->count(5)->for(Company::factory())->create([
            'status' => 'PENDING_LINE_MANAGER',
        ]);
    }
}
```

**LLM Guardrail:** Prefer Factories over raw SQL fixture files (`@Sql`-style) — they're type-checked, refactor-safe (renaming a column breaks the factory at compile-ish time via static analysis, not silently at runtime), and composable via relationships (`->for()`, `->has()`).

### Migrations Run Automatically in `RefreshDatabase`
No separate "test migrations" step is needed — Pest's `RefreshDatabase` trait runs the real `database/migrations` against the test connection, so migrations and application code can never drift, unlike a hand-maintained SQL fixture file.

---

## E2E Tests

### Playwright (against a running `php artisan serve` or staging URL — framework-agnostic, unchanged)
```typescript
// e2e/leave-request.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Leave Request Flow', () => {
  test('employee creates request → manager approves', async ({ page }) => {
    await login(page, 'employee@company.com', 'password');

    await page.goto('/leave-requests/new');
    await page.selectOption('[name="leaveType"]', 'ANNUAL');
    await page.fill('[name="startDate"]', '2026-08-01');
    await page.fill('[name="endDate"]', '2026-08-10');
    await page.fill('[name="reason"]', 'Summer vacation');
    await page.click('button[type="submit"]');
    await expect(page.locator('.toast')).toContainText('Submitted');

    await login(page, 'manager@company.com', 'password');
    await page.goto('/approvals');
    await page.click('button:has-text("Approve")');
    await page.fill('[name="comments"]', 'Approved');
    await page.click('button:has-text("Confirm")');

    await expect(page.locator('.toast')).toContainText('Approved');
  });
});
```

### Laravel Dusk (Alternative — When the Frontend is Blade/Livewire, Not a Separate SPA)
```php
<?php
// tests/Browser/LeaveRequestApprovalTest.php

use Laravel\Dusk\Browser;

it('approves a leave request end to end', function () {
    $manager = User::factory()->manager()->create();
    $request = LeaveRequest::factory()->pending()->create();

    $this->browse(function (Browser $browser) use ($manager, $request) {
        $browser->loginAs($manager)
            ->visit('/approvals')
            ->press('@approve-button')
            ->waitForText('Approved');
    });
});
```

**LLM Guardrail:** Use Playwright when the frontend is a separate React SPA (matches `authorization-laravel`'s frontend section). Use Dusk only for Blade/Livewire-rendered pages where there's no separate JS app to drive independently.

---

## Performance Testing (k6 — Unchanged, Backend-Agnostic)

```javascript
// load/leave-requests.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '2m', target: 50 },
    { duration: '5m', target: 50 },
    { duration: '2m', target: 100 },
    { duration: '5m', target: 100 },
    { duration: '2m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    http_reqs: ['rate>100'],
  },
};

export default function () {
  const token = getAuthToken();
  const res = http.get('https://api.example.com/api/v1/leave-requests', {
    headers: { Authorization: `Bearer ${token}` },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
  sleep(1);
}
```

**Note:** Point load tests at a server running with `php artisan octane:start` (Swoole/RoadRunner) or behind PHP-FPM sized for the expected concurrency — a `php artisan serve` dev server will bottleneck long before the app does and produce misleading results.

---

## CI/CD Integration

### GitHub Actions Example
```yaml
# .github/workflows/test.yml
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_DB: lms_test, POSTGRES_USER: test, POSTGRES_PASSWORD: test }
        ports: [5432:5432]
        options: --health-cmd="pg_isready" --health-interval=10s --health-timeout=5s --health-retries=5

    steps:
      - uses: actions/checkout@v4

      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.3'
          extensions: mbstring, pdo_pgsql, redis
          coverage: pcov

      - name: Install dependencies
        run: composer install --prefer-dist --no-progress

      - name: Copy .env
        run: cp .env.testing .env && php artisan key:generate

      - name: Static analysis
        run: vendor/bin/phpstan analyse --memory-limit=1G

      - name: Unit + Feature Tests
        run: vendor/bin/pest --parallel --coverage --min=80

      - name: Mutation Tests
        run: vendor/bin/infection --threads=4 --min-msi=80
        if: always()

      - name: OpenAPI Contract Tests
        run: vendor/bin/pest --group=contract

      - name: E2E Tests
        run: npx playwright test
        env: { BASE_URL: http://localhost:8000 }

      - name: Performance Tests
        run: k6 run load/leave-requests.js
        if: github.event_name == 'schedule' || github.ref == 'refs/heads/main'
```

---

## Code Review Checklist

- [ ] Unit tests: business rules, calculators, Actions — 80%+ coverage (`pest --coverage --min=80`)
- [ ] Feature/integration tests: Eloquent models and HTTP endpoints, run against `RefreshDatabase`
- [ ] Testcontainers Postgres suite exists for anything SQLite semantics can't faithfully cover
- [ ] Contract tests: OpenAPI/Spectator (or Pact) for all public APIs
- [ ] Property-based tests for mathematical/invariant business rules
- [ ] Mutation testing: ≥ 80% MSI in `app/Actions` and `app/Services` (Infection)
- [ ] E2E tests: 10 critical user journeys (Playwright for SPA, Dusk for Blade/Livewire)
- [ ] Performance tests: k6 with thresholds, run against Octane/FPM — never against `artisan serve`
- [ ] Test data: Eloquent Factories only — no hand-built models or raw SQL fixtures
- [ ] **Every Policy/permission check has an explicit negative-path test (`assertForbidden()`)** — see `authorization-laravel`
- [ ] No flaky tests; `--parallel` runs are deterministic (no shared mutable state across tests)
- [ ] Test execution < 10 min (unit+feature via `--parallel`), < 10 min (E2E)
- [ ] Static analysis (PHPStan/Larastan) passes at CI-gated level, run before tests
- [ ] Coverage reports uploaded (Codecov/SonarQube), including mutation score trend
