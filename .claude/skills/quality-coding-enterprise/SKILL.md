---
name: quality-coding-enterprise
description: SOLID principles, Clean Architecture, Domain-Driven Design tactical patterns, and code quality standards for enterprise software. Applies across all stacks (Java, C#, TypeScript, Python). Compose with any stack-specific skill (spring-boot-enterprise, nestjs-enterprise, react-enterprise-*).
---

# Quality Coding Enterprise

**Source:** Clean Architecture (Robert C. Martin), DDD (Eric Evans), SOLID principles, enterprise-foundation. Stack-agnostic — composes with all language/framework skills.

---

## 1. SOLID Principles

### S — Single Responsibility

A module should have **one reason to change** — one actor who would request that change.

```
❌ Bad: EmployeeService handles persistence, email, reporting, and payroll
✅ Good: EmployeeRepository + EmailNotifier + ReportGenerator + PayrollCalculator
```

**Test:** Describe the class in one sentence. If you use "and" or "or", split it.

```java
// ❌ Violation — three responsibilities
public class InvoiceService {
    public void calculateTotal(Invoice inv) { /* ... */ }
    public void saveToDatabase(Invoice inv) { /* ... */ }
    public void sendEmail(Invoice inv) { /* ... */ }
}

// ✅ Split by responsibility
public class InvoiceCalculator { public Money calculate(Invoice inv) { /* ... */ } }
public class InvoiceRepository { public void save(Invoice inv) { /* ... */ } }
public class InvoiceNotifier { public void send(Invoice inv) { /* ... */ } }
```

### O — Open/Closed

Open for extension, **closed for modification**. Add behavior without changing existing code.

```typescript
// ❌ Violation — switch on type requires modification
function getDiscount(customer: Customer): number {
  switch (customer.type) {
    case 'regular': return 0;
    case 'vip': return 0.2;
    case 'employee': return 0.3;
  }
}

// ✅ Polymorphic — new types via new classes, no modification
interface DiscountStrategy { getDiscount(): number; }
class RegularDiscount implements DiscountStrategy { getDiscount() { return 0; } }
class VipDiscount implements DiscountStrategy { getDiscount() { return 0.2; } }

function getDiscount(strategy: DiscountStrategy): number {
  return strategy.getDiscount();
}
```

### L — Liskov Substitution

Derived classes must be **substitutable** for their base classes without altering correctness.

```java
// ❌ Violation — Rectangle sets width/height independently, Square must override
class Rectangle {
    void setWidth(int w) { this.width = w; }
    void setHeight(int h) { this.height = h; }
}
class Square extends Rectangle {
    void setWidth(int w) { super.setWidth(w); super.setHeight(w); }
    void setHeight(int h) { super.setWidth(h); super.setHeight(h); }
}
// Client breaks: rect.setWidth(5); rect.setHeight(10); // Square becomes 10x10 not 5x10

// ✅ Fix — don't inherit rectangle, use a common Shape abstraction
interface Shape { int area(); }
class Rectangle implements Shape { /* own width/height */ }
class Square implements Shape { /* own side */ }
```

**Test:** If substituting a derived class breaks unit tests or invariants, LSP is violated.

### I — Interface Segregation

Clients should not depend on interfaces they don't use. **Split fat interfaces.**

```typescript
// ❌ Violation — every client depends on methods it doesn't need
interface Worker { work(): void; eat(): void; sleep(): void; }

// ✅ Segregated by role
interface Workable { work(): void; }
interface Eatable { eat(): void; }
interface Sleepable { sleep(): void; }

class HumanWorker implements Workable, Eatable, Sleepable { /* all three */ }
class RobotWorker implements Workable { /* only work */ }
```

### D — Dependency Inversion

**Depend on abstractions, not concretions.** High-level modules should not depend on low-level modules.

```java
// ❌ Violation — high-level depends on low-level concrete class
class ReportService {
    private MySQLRepository repo = new MySQLRepository();
}

// ✅ Both depend on abstraction
interface ReportRepository { List<Report> findAll(); }
class MySQLRepository implements ReportRepository { /* ... */ }
class ReportService {
    private final ReportRepository repo;  // Inject abstraction
}
```

**DI Container rule:** Wire concretions at the composition root only. Everywhere else, code to interfaces.

---

## 2. Clean Architecture

### Dependency Rule

Source code dependencies point **inward**. Nothing in an inner circle knows about an outer circle.

```
┌────────────────────────────────────────────────┐
│            Frameworks & Drivers                 │
│  (DB, Web, UI, Devices, External APIs)          │
│  ┌────────────────────────────────────────┐    │
│  │      Interface Adapters                 │    │
│  │  (Controllers, Presenters,               │    │
│  │   Gateways, Repositories)                │    │
│  │  ┌────────────────────────────────┐     │    │
│  │  │   Application Use Cases         │     │    │
│  │  │   (Interactors, Services)       │     │    │
│  │  │  ┌──────────────────┐           │     │    │
│  │  │  │  Enterprise       │           │     │    │
│  │  │  │  Business         │           │     │    │
│  │  │  │  Rules (Entities,  │           │     │    │
│  │  │  │  Value Objects)   │           │     │    │
│  │  │  └──────────────────┘           │     │    │
│  │  └────────────────────────────────┘     │    │
│  └────────────────────────────────────────┘    │
└────────────────────────────────────────────────┘
```

### Layer Responsibilities

| Layer | Contains | Depends On |
|-------|----------|------------|
| **Entities** | Business objects, value objects, enums | Nothing |
| **Use Cases** | Application-specific business rules, ports (interfaces) | Entities |
| **Interface Adapters** | Controllers, presenters, DTOs, repository implementations | Use Cases (ports) |
| **Frameworks** | Spring, Express, React, DB drivers, Kafka clients | Interface Adapters |

### Package Structure (Java/C# Example)

```
com.company.application/
├── domain/                      # Enterprise Business Rules
│   ├── entity/                  # Aggregates, entities
│   ├── vo/                      # Value objects (immutable)
│   ├── repository/              # Repository interfaces (ports)
│   ├── service/                 # Domain services
│   ├── event/                   # Domain events
│   └── spec/                    # Specification objects
├── application/                 # Application Use Cases
│   ├── port/                    # Input ports (inbound interfaces)
│   │   └── inbound/
│   ├── port/                    # Output ports (outbound interfaces)
│   │   └── outbound/
│   ├── dto/                     # Use case DTOs
│   ├── mapper/                  # Entity-to-DTO mappers
│   └── service/                 # Interactors (implement use cases)
├── adapter/                     # Interface Adapters
│   ├── web/                     # REST controllers, request/response DTOs
│   ├── persistence/             # JPA/ORM repositories, DAOs
│   ├── messaging/                # Kafka/RabbitMQ producers/consumers
│   └── client/                  # External API clients (REST, gRPC)
└── shared/                      # Cross-cutting
    ├── annotation/               # Custom annotations
    ├── exception/                # Base exceptions
    └── util/                     # Pure utility functions
```

---

## 3. Domain-Driven Design (Tactical)

### Building Blocks

| Pattern | Purpose | Example |
|---------|---------|---------|
| **Entity** | Has identity, mutable lifecycle | `Employee { id, name, hireDate }` |
| **Value Object** | Immutable, compared by value | `Money { amount, currency }`, `Address` |
| **Aggregate** | Cluster of entities with consistency boundary | `PurchaseOrder { items, total, status }` |
| **Aggregate Root** | Only aggregate member accessible from outside | `PurchaseOrder` (not `LineItem` directly) |
| **Domain Event** | Something meaningful that happened | `OrderShippedEvent { orderId, timestamp }` |
| **Repository** | Collection-like persistence abstraction | `interface OrderRepository` |
| **Domain Service** | Stateless operation not fitting an entity | `PricingService.calculateTax()` |
| **Specification** | Business rule as a predicate object | `OverdueInvoiceSpec.isSatisfiedBy(invoice)` |

### Aggregate Rules

1. **One aggregate = one transaction.** Never modify multiple aggregates in one transaction. Use domain events + eventual consistency.
2. **Reference other aggregates by ID only.** Never hold object references across aggregate boundaries.
3. **Persistence ignorance.** Aggregates are plain objects — no ORM annotations, no base classes.
4. **Size by consistency.** An aggregate includes only what must be consistent together.

```java
// Aggregate Root
public class PurchaseOrder {
    private OrderId id;
    private Money total;
    private OrderStatus status;
    private List<LineItem> items;  // Part of the aggregate

    public void addItem(ProductId productId, int quantity, Money price) {
        items.add(new LineItem(productId, quantity, price));
        recalculateTotal();
    }

    public void submit() {
        if (items.isEmpty()) throw new IllegalStateException("Cannot submit empty order");
        this.status = OrderStatus.SUBMITTED;
        registerEvent(new OrderSubmittedEvent(id));
    }
}

// Value Object
public record Money(BigDecimal amount, Currency currency) {
    public Money {
        if (amount.compareTo(BigDecimal.ZERO) < 0)
            throw new IllegalArgumentException("Negative amount");
    }
    public Money add(Money other) {
        if (!this.currency.equals(other.currency))
            throw new IllegalArgumentException("Currency mismatch");
        return new Money(this.amount.add(other.amount), this.currency);
    }
}
```

---

## 4. Module Coupling & Cohesion

### Coupling Metrics (Aim Low)

| Type | Rating | Description |
|------|--------|-------------|
| **Content coupling** | ❌ Worst | One module modifies internal data of another |
| **Common coupling** | ❌ Bad | Shared global state |
| **Control coupling** | ⚠️ Poor | Passing flags to control behavior (`process(type: 'pdf')`) |
| **Stamp coupling** | ⚡ Fair | Passing entire object when only few fields needed |
| **Data coupling** | ✅ Good | Passing only primitive parameters |
| **Message coupling** | ✅✅ Best | No shared state; decoupled via events |

### Cohesion Metrics (Aim High)

| Type | Rating | Description |
|------|--------|-------------|
| **Coincidental** | ❌ Worst | Random functions grouped arbitrarily |
| **Logical** | ❌ Bad | `Utils.doSomething()` catch-all |
| **Temporal** | ⚠️ Weak | "Initialization" module |
| **Procedural** | ⚡ Fair | Steps of a procedure |
| **Communicational** | ✅ Good | Operates on same data |
| **Sequential** | ✅✅ Better | Output of one is input of another |
| **Functional** | ✅✅✅ Best | Single well-defined responsibility |

---

## 5. Code Health & Quality Standards

### Complexity Budget

| Metric | Threshold | Action |
|--------|-----------|--------|
| **Cyclomatic complexity** | > 10 per method | Extract into smaller methods |
| **Method lines** | > 30 | Split |
| **Class lines** | > 300 | Split |
| **Method parameters** | > 3 | Introduce parameter object (record) |
| **Nesting depth** | > 3 | Early return, extract, or guard clause |
| **Null checks per method** | > 2 | Introduce Null Object pattern or Optional |
| **Boolean parameters** | > 0 | Split method or introduce enum |

### Naming Conventions

```
Classes / Types       → PascalCase, noun/entity      CustomerRepository
Methods / Functions   → camelCase, verb              calculateTotal()
Variables             → camelCase, descriptive       pendingApprovalCount
Constants             → UPPER_SNAKE_CASE             MAX_RETRY_COUNT
Booleans              → is/has/should prefix         isActive, hasPermission
Records / DTOs        → PascalCase + suffix          CustomerDto, CreateOrderRequest
Exceptions            → PascalCase + Exception       InsufficientFundsException
Test methods          → snake_case, describe behavior should_throw_when_insufficient_funds
```

### Code Review Checklist

- [ ] Single Responsibility — class has one reason to change
- [ ] No primitive obsession — value objects for domain concepts (Email, Money, Phone)
- [ ] No null returns from collections — return empty list
- [ ] No output parameters — return a result object
- [ ] No static methods with side effects
- [ ] No mutable state exposed — defensive copies or immutability
- [ ] All conditional logic has an else/default branch
- [ ] Exceptions at the right level — catch what you can handle, let others propagate
- [ ] Logging at boundaries, not inside every method
- [ ] Tests verify behavior, not implementation
- [ ] Test names describe scenario + expected outcome
- [ ] No commented-out code

---

## 6. Design Patterns (Enterprise-Focused)

### When to Use What

| Pattern | Problem | When NOT to Use |
|---------|---------|----------------|
| **Strategy** | Multiple algorithms for one behavior | Only one algorithm exists |
| **Factory Method** | Object creation logic varies | Simple constructor suffices |
| **Builder** | Complex object construction | Fewer than 4 constructor params |
| **Observer / Event** | One-to-many notification | Simple callback works |
| **Decorator** | Add behavior without subclassing | Can add directly to class |
| **Adapter** | Incompatible interfaces | Both teams can coordinate on API |
| **Ports & Adapters** | Hexagonal architecture | Monolith with no external integrations |
| **Specification** | Combinable business rules | Simple if-statement suffices |
| **Null Object** | Avoid null checks | Null is truly exceptional |
| **Unit of Work** | Track changes for commit | Single-table operations |

---

## 7. Clean Architecture Enforcement (Java/Spring Example)

```java
// ────────────────────────────────────────────────
// LAYER 1: Domain Entity — zero framework dependencies
// ────────────────────────────────────────────────
public class PurchaseOrder {
    private OrderId id;
    private OrderStatus status;
    private List<LineItem> items;
    // No JPA annotations, no Spring imports
}

// ────────────────────────────────────────────────
// LAYER 2: Use Case Port — interface in domain/application
// ────────────────────────────────────────────────
public interface PurchaseOrderRepository {
    void save(PurchaseOrder order);
    Optional<PurchaseOrder> findById(OrderId id);
}

// ────────────────────────────────────────────────
// LAYER 3: Interface Adapter — Spring/JPA dependency
// ────────────────────────────────────────────────
@Repository
public class JpaPurchaseOrderRepository implements PurchaseOrderRepository {
    private final SpringDataJpaRepo springRepo;
    // Maps between JPA entities and domain entities
}
```

---

## 8. Test-Driven Quality

### Test Pyramid (Enterprise)

```
     ╱╲         E2E (5%) — critical user journeys
    ╱  ╲        Integration (15%) — ports, adapters, DB, messaging
   ╱────╲       Component (20%) — use cases with mocked ports
  ╱──────╲      Unit (60%) — entities, value objects, domain services
```

### What to Test at Each Level

| Level | What | Not What |
|-------|------|----------|
| **Unit** | Business rules, value objects, domain logic, pure functions | Framework wiring, DB queries, HTTP calls |
| **Component** | Use case orchestration, port interactions | External system behavior |
| **Integration** | Repository implementations, message serialization, HTTP clients | Business logic (already tested) |
| **E2E** | Critical user journeys, auth flows | Edge cases (already tested) |

---

## 9. Error Handling Strategy

- **Domain exceptions** — extend a base `DomainException`, handled by outer layers
- **Technical exceptions** — wrap at boundary, translate to domain-agnostic errors
- **Never catch what you can't handle** — let it propagate to error boundary
- **Result pattern** — preferred for expected failure modes (validation, not-found)

```java
public sealed interface Result<T> permits Success, Failure {
    record Success<T>(T value) implements Result<T> {}
    record Failure<T>(String error, int code) implements Result<T> {}
}

// Usage
Result<Money> result = pricingService.calculate(order);
return switch (result) {
    case Result.Success<Money> s -> ResponseEntity.ok(s.value());
    case Result.Failure<Money> f -> ProblemDetail.forStatusAndDetail(
        HttpStatus.BAD_REQUEST, f.error());
};
```

---

## 10. Code Review Anti-Patterns (Reject On Sight)

| Anti-Pattern | Why | Fix |
|-------------|-----|-----|
| `*Util` / `*Helper` class | No cohesion, violates SRP | Split into domain-appropriate classes |
| `instanceof` checks in business logic | Violates OCP, LSP | Polymorphism or visitor pattern |
| `null` returned from collection | Forces null check on caller | Return `List.empty()` |
| Shotgun surgery (one change = many files) | High coupling | Review module boundaries |
| Magic numbers / strings | Unmaintainable | Named constants or enums |
| Getter/setter on every field | Anemic domain model | Behavior-rich domain objects |
| `// TODO` in production code | Indefinite debt | Create ticket or fix now |
| Feature envy (class uses another's data) | Method belongs elsewhere | Move method |
| God class (500+ lines) | Multiple responsibilities | Extract |

---

## References

- `enterprise-foundation` — base patterns for all enterprise skills
- `spring-boot-enterprise` / `nestjs-enterprise` — stack-specific clean architecture
- `rest-api-enterprise` — RFC 7807, pagination, OpenAPI
- `testing-enterprise` — test patterns, coverage, contract testing
