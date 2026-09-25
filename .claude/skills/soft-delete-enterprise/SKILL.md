---
name: soft-delete-enterprise
description: Enterprise soft delete architecture for Spring Boot 4.x, Hibernate 6.4+, Java 25. Use when implementing soft deletion patterns, cascade handling, uniqueness resolution, admin restoration workflows, or purge operations on JPA/Hibernate entities.
---

# Enterprise Soft Delete Architecture

**Target Frameworks:** Spring Boot 4.x | Hibernate 6.4+ | Java 25

Provide a clean, maintainable soft-deletion architecture that abstracts DB flags, handles cascading, manages deleted records via admin workflows, and preserves entity uniqueness without relying on DB-specific partial indexes.

## Skill Architecture Overview

```
                            ┌─────────────────────────┐
                            │   Admin / Restoration   │
                            │      Controller         │
                            └────────────┬────────────┘
                                         │ (bypasses default filter via native queries)
                                         ▼
┌───────────────────────────┐   ┌─────────────────────┐   ┌─────────────────────────────┐
│  Standard User Query      │──▶│  Domain Service     │──▶│  SoftDeleteRepository<T>    │
└───────────────────────────┘   └─────────────────────┘   └──────────────┬──────────────┘
  (Filtered by Hibernate)                                                │
                                                                          ▼
                                                       ┌─────────────────────────────┐
                                                       │  Hibernate @SoftDelete      │
                                                       │ (Injects predicate/time)    │
                                                       └─────────────────────────────┘
```

---

## 1. Base Entity Definition

Use `@SoftDelete` with `SoftDeleteType.TIMESTAMP` to track exact deletion times instead of simple boolean flags.

```java
package com.example.domain.common;

import org.hibernate.annotations.SoftDelete;
import org.hibernate.annotations.SoftDeleteType;
import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import java.time.Instant;

@MappedSuperclass
@SoftDelete(columnName = "deleted_at", strategy = SoftDeleteType.TIMESTAMP)
public abstract class BaseSoftDeleteEntity {

    @Column(name = "deleted_at", insertable = false, updatable = false)
    private Instant deletedAt;

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
```

---

## 2. Specialized Repository Architecture

Hibernate's `@SoftDelete` automatically applies a filter to standard JPA methods. To view, manage, and restore soft-deleted records, extend repositories with explicit admin bypass methods.

```java
package com.example.repository;

import com.example.domain.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {

    // =========================================================================
    // 1. STANDARD DATA ACCESS (Hibernate appends "WHERE deleted_at IS NULL")
    // =========================================================================
    Optional<Product> findBySku(String sku);

    // =========================================================================
    // 2. ADMIN & MANAGED ACCESS (Bypasses @SoftDelete using Native SQL)
    // =========================================================================

    @Query(value = "SELECT * FROM products WHERE id = :id", nativeQuery = true)
    Optional<Product> findByIdIncludingDeleted(@Param("id") Long id);

    @Query(value = "SELECT * FROM products WHERE deleted_at IS NOT NULL", nativeQuery = true)
    List<Product> findAllDeleted();

    @Query(value = "SELECT * FROM products WHERE id = :id AND deleted_at IS NOT NULL", nativeQuery = true)
    Optional<Product> findDeletedById(@Param("id") Long id);

    // =========================================================================
    // 3. RESTORATION & HARD PURGE OPERATIONS
    // =========================================================================

    @Modifying
    @Query(value = "UPDATE products SET deleted_at = NULL WHERE id = :id", nativeQuery = true)
    int restoreById(@Param("id") Long id);

    @Modifying
    @Query(value = "DELETE FROM products WHERE id = :id", nativeQuery = true)
    int hardPurgeById(@Param("id") Long id);
}
```

---

## 3. Unique Constraint Resolution

Enterprise architectures choose one of three industry-standard patterns depending on their database engine and audit compliance needs.

### Enterprise Comparison Matrix

| Approach | Preserves Business Data? | Safe from Truncation? | Native DB Enforcement? | Enterprise Readiness |
|---|---|---|---|---|
| Suffixing (`_deleted_...`) | No (Mutates data) | No | No | Anti-pattern |
| Partial Unique Index | Yes | Yes | Yes | Gold Standard |
| Composite + Sentinel Date | Yes | Yes | Yes | High (Cross-DB) |
| Archive Table Move | Yes | Yes | Yes | High (High-volume) |

---

### Pattern A: Partial Unique Index (Gold Standard)

Supported natively by PostgreSQL, SQL Server, Oracle, and MySQL 8.0+ (via expression indexes). Uniqueness is enforced only on active rows. The application code and data remain untouched.

```sql
-- PostgreSQL / SQL Server
CREATE UNIQUE INDEX uk_products_sku_active 
ON products (sku) 
WHERE deleted_at IS NULL;
```

```java
@Entity
@Table(name = "products")
@org.hibernate.annotations.FilterDef(
    name = "softDeleteFilter",
    condition = "deleted_at IS NULL",
    parameters = @org.hibernate.annotations.ParamDef(name = "deletedAt", type = Instant.class)
)
@org.hibernate.annotations.Filter(name = "softDeleteFilter", condition = "deleted_at IS NULL")
public class Product extends BaseSoftDeleteEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String sku;

    @Column(nullable = false)
    private String name;

    // No prepareForSoftDelete() needed - DB handles uniqueness via partial index
}
```

**When to use:** PostgreSQL, SQL Server, Oracle, MySQL 8.0+ — single-database deployments.

---

### Pattern B: Composite Unique Key with Sentinel Date

For cross-database compatibility (e.g., H2 for tests and Oracle for prod), use a composite key of `(sku, deleted_at)`. Because SQL standard treats `NULL != NULL` (allowing duplicate `(SKU, NULL)` entries in some databases), active rows use a sentinel date instead of NULL.

```sql
-- Database Table Definition
CREATE TABLE products (
    id BIGINT PRIMARY KEY,
    sku VARCHAR(50) NOT NULL,
    deleted_at TIMESTAMP NOT NULL DEFAULT '1970-01-01 00:00:00',
    CONSTRAINT uk_products_sku_deleted_at UNIQUE (sku, deleted_at)
);
```

- **Active Record:** `('PROD-100', '1970-01-01 00:00:00')` — Enforces uniqueness among active rows.
- **Deleted Record:** `('PROD-100', '2026-07-31 09:30:00')` — Frees up `PROD-100` for a new active record instantly without modifying the SKU string.

```java
@Entity
@Table(name = "products", uniqueConstraints = {
    @UniqueConstraint(name = "uk_products_sku_deleted_at", columnNames = {"sku", "deleted_at"})
})
public class Product extends BaseSoftDeleteEntity {

    private static final Instant SENTINEL_DATE = Instant.parse("1970-01-01T00:00:00Z");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String sku;

    @Column(nullable = false)
    private String name;

    @Override
    public void prepareForSoftDelete() {
        // No mutation needed - Hibernate @SoftDelete sets deleted_at to actual timestamp
        // This automatically frees the (sku, sentinel) unique constraint
    }

    public static Instant sentinelDate() {
        return SENTINEL_DATE;
    }
}
```

```java
@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {

    // Hibernate @SoftDelete handles the sentinel automatically via SoftDeleteType.TIMESTAMP
    Optional<Product> findBySku(String sku);
}
```

**When to use:** Multi-database support (H2 + PostgreSQL/Oracle), strict SQL standard compliance.

---

### Pattern C: Archive / History Table Pattern

For high-volume enterprise software, soft-deleted rows are moved out of operational tables into a separate archive table.

```
[Operational Table: products] ---> (On Delete) ---> [Archive Table: products_archive]
  - Only active records                                - Full historical records
  - Clean UNIQUE(sku) constraint                        - No unique constraint on SKU
```

**Pros:** Keeps main tables lean, queries fast, preserves perfect unique constraints, and isolates historic data.

**Cons:** Requires a migration step (via database trigger, Spring Batch, or domain service) on deletion.

```java
@Entity
@Table(name = "products")
public class Product extends BaseSoftDeleteEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String sku;

    @Column(nullable = false)
    private String name;
}
```

```java
@Entity
@Table(name = "products_archive")
public class ProductArchive {

    @Id
    private Long id;

    @Column(nullable = false)
    private String sku;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private Instant deletedAt;

    @Column(nullable = false)
    private String deletedBy;

    // Full audit fields preserved
    private Instant createdAt;
    private Instant updatedAt;
}
```

```java
@Service
@Transactional
public class ProductArchiveService {

    private final ProductRepository productRepository;
    private final ProductArchiveRepository archiveRepository;

    public ProductArchiveService(ProductRepository productRepository,
                                  ProductArchiveRepository archiveRepository) {
        this.productRepository = productRepository;
        this.archiveRepository = archiveRepository;
    }

    public void softDeleteProduct(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product not found with ID: " + id));

        // Move to archive BEFORE soft-delete
        ProductArchive archive = mapToArchive(product);
        archiveRepository.save(archive);

        // Execute soft-delete (Hibernate @SoftDelete sets deleted_at)
        productRepository.delete(product);
    }

    public void restoreProduct(Long id) {
        ProductArchive archive = archiveRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Archived record not found with ID: " + id));

        Product product = mapToEntity(archive);
        productRepository.save(product);

        archiveRepository.deleteById(id);
    }

    private ProductArchive mapToArchive(Product product) {
        ProductArchive archive = new ProductArchive();
        archive.setId(product.getId());
        archive.setSku(product.getSku());
        archive.setName(product.getName());
        archive.setDeletedAt(Instant.now());
        return archive;
    }

    private Product mapToEntity(ProductArchive archive) {
        Product product = new Product();
        product.setId(archive.getId());
        product.setSku(archive.getSku());
        product.setName(archive.getName());
        return product;
    }
}
```

**When to use:** High-volume systems, audit-heavy domains, regulatory compliance requiring immutable deletion history.

---

### Anti-Pattern: Suffixing (Do Not Use)

The suffixing pattern (`sku + "_deleted_" + timestamp`) mutates business data, is unsafe from truncation, and has no native DB enforcement. **Do not use in enterprise systems.**

```java
// ANTI-PATTERN - DO NOT USE
public void prepareForSoftDelete() {
    this.sku = this.sku + "_deleted_" + System.currentTimeMillis();
}
```

**Why it fails:**
- **Mutates business data** — Original SKU is lost forever
- **Unsafe from truncation** — String concatenation can exceed column limits
- **No native enforcement** — Uniqueness depends entirely on application code
- **Breaks restoration** — Must parse timestamp from SKU to recover original value
- **Audit nightmare** — Historical records contain corrupted business keys

---

## 4. Relational Cascading Rules

Ensure that when a parent entity is soft-deleted, child entities are automatically soft-deleted in step.

| Relationship | Cascade Strategy | Behavior |
|---|---|---|
| Parent -> Child (`@OneToMany`) | `CascadeType.ALL` or `REMOVE` | Soft-deleting the parent issues soft-delete updates to all children if children also have `@SoftDelete`. |
| Child -> Parent (`@ManyToOne`) | No Deletion Cascade | Do not cascade soft-deletes up to parents. |
| Many-To-Many | Join Table Cleanup | Hibernate automatically manages references in standard mapping scenarios. |

```java
@Entity
@Table(name = "categories")
public class Category extends BaseSoftDeleteEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Soft-deleting Category soft-deletes all child Products automatically
    @OneToMany(mappedBy = "category", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Product> products = new ArrayList<>();
}
```

---

## 5. Domain & Management Service Layer

Encapsulates lifecycle, restore, and purge actions. Service implementation depends on which uniqueness pattern is chosen.

### Pattern A/B Service (Partial Index or Composite Key)

```java
package com.example.service;

import com.example.domain.Product;
import com.example.repository.ProductRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class ProductManagementService {

    private final ProductRepository productRepository;

    public ProductManagementService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    // --- STANDARD USER OPERATIONS ---

    public void softDeleteProduct(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product not found with ID: " + id));

        // No mutation needed - DB partial index or composite key handles uniqueness
        productRepository.delete(product);
    }

    // --- ADMIN / MANAGEMENT OPERATIONS ---

    @Transactional(readOnly = true)
    public List<Product> getAllSoftDeletedProducts() {
        return productRepository.findAllDeleted();
    }

    public void restoreProduct(Long id) {
        int updated = productRepository.restoreById(id);
        if (updated == 0) {
            throw new EntityNotFoundException("Soft-deleted product not found with ID: " + id);
        }
    }

    public void hardPurgeProduct(Long id) {
        int purged = productRepository.hardPurgeById(id);
        if (purged == 0) {
            throw new EntityNotFoundException("Record not found for permanent deletion with ID: " + id);
        }
    }
}
```

### Pattern C Service (Archive Table)

```java
package com.example.service;

import com.example.domain.Product;
import com.example.domain.ProductArchive;
import com.example.repository.ProductArchiveRepository;
import com.example.repository.ProductRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class ProductManagementService {

    private final ProductRepository productRepository;
    private final ProductArchiveRepository archiveRepository;

    public ProductManagementService(ProductRepository productRepository,
                                    ProductArchiveRepository archiveRepository) {
        this.productRepository = productRepository;
        this.archiveRepository = archiveRepository;
    }

    // --- STANDARD USER OPERATIONS ---

    public void softDeleteProduct(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product not found with ID: " + id));

        // Move to archive before soft-delete
        ProductArchive archive = mapToArchive(product);
        archiveRepository.save(archive);

        // Execute soft-delete
        productRepository.delete(product);
    }

    // --- ADMIN / MANAGEMENT OPERATIONS ---

    @Transactional(readOnly = true)
    public List<ProductArchive> getAllSoftDeletedProducts() {
        return archiveRepository.findAll();
    }

    public void restoreProduct(Long id) {
        ProductArchive archive = archiveRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Archived record not found with ID: " + id));

        Product product = mapToEntity(archive);
        productRepository.save(product);
        archiveRepository.deleteById(id);
    }

    public void hardPurgeProduct(Long id) {
        archiveRepository.deleteById(id);
    }

    private ProductArchive mapToArchive(Product product) {
        ProductArchive archive = new ProductArchive();
        archive.setId(product.getId());
        archive.setSku(product.getSku());
        archive.setName(product.getName());
        archive.setDeletedAt(Instant.now());
        return archive;
    }

    private Product mapToEntity(ProductArchive archive) {
        Product product = new Product();
        product.setId(archive.getId());
        product.setSku(archive.getSku());
        product.setName(archive.getName());
        return product;
    }
}
```

---

## 6. Management API Contract Pattern

When presenting soft-deleted data and management capabilities over REST APIs, follow this standardized endpoint structure:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/admin/products/deleted` | List all soft-deleted records |
| `GET` | `/api/v1/admin/products/deleted/{id}` | View specific soft-deleted record detail |
| `POST` | `/api/v1/admin/products/{id}/restore` | Restore soft-deleted record |
| `DELETE` | `/api/v1/admin/products/{id}/purge` | Permanent DB row delete |

---

## Implementation Checklist

### Choose Your Uniqueness Pattern

- [ ] **Pattern A:** Partial Unique Index — Use for PostgreSQL/SQL Server/Oracle/MySQL 8.0+
- [ ] **Pattern B:** Composite + Sentinel Date — Use for cross-database compatibility
- [ ] **Pattern C:** Archive Table — Use for high-volume/audit-heavy systems
- [ ] **Never use** suffixing pattern (`_deleted_...`) — Anti-pattern

### Core Implementation

- [ ] Extend `BaseSoftDeleteEntity` for all entities requiring soft deletion
- [ ] Add `@SoftDelete(columnName = "deleted_at", strategy = SoftDeleteType.TIMESTAMP)` to base class
- [ ] Create repository with native query admin bypass methods
- [ ] Implement `softDeleteProduct()` (no mutation needed for Patterns A/B)
- [ ] Implement `restoreProduct()` (no SKU restoration needed for Patterns A/B)
- [ ] Implement `hardPurgeProduct()` for permanent deletion
- [ ] Set cascade type `ALL` or `REMOVE` on `@OneToMany` parent-child relationships
- [ ] Create admin REST controller following the management API contract
- [ ] Add `@Transactional(readOnly = true)` on read-only admin queries

### Pattern-Specific

- [ ] **Pattern A:** Create partial unique index in Flyway migration
- [ ] **Pattern B:** Add composite unique constraint `(sku, deleted_at)` and set sentinel default
- [ ] **Pattern C:** Create `ProductArchive` entity and archive repository, implement move-on-delete logic
