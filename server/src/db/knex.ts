import knexFactory from 'knex';
import { env } from '../config/env.js';

/**
 * Shared Knex/pg connection pool for the API. Migrations run separately via
 * the `migrations` workspace's own knexfile — this is the runtime query
 * connection, not the migration runner.
 */
export const db = knexFactory({
  client: 'pg',
  connection: env.databaseUrl,
  pool: { min: 2, max: 10 },
});
