// Test-only defaults so `config/env.ts`'s required-var checks pass without a
// real .env file (CI, fresh clones). Never used to actually connect — routes
// that touch the DB are covered by integration tests once a test DB exists.
process.env.DATABASE_URL ??= 'postgres://hms:hms@localhost:5432/hms_test';
process.env.JWT_SECRET ??= 'test-secret';
