import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import knexFactory from 'knex';
import { up as upInitialSchema } from '../../../migrations/db/migrations/20260101000000_initial_schema.js';
import { up as upIdSequences } from '../../../migrations/db/migrations/20260102000000_id_sequences.js';
import { seed as seedMasterData } from '../../../migrations/db/seeds/001_master_data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const TEST_ADMIN_STAFF_ID = 'INTEGRATION-TEST-ADMIN';

/**
 * Runs once before the whole integration suite: migrates + seeds a real
 * Postgres (DATABASE_URL) and seeds a SystemAdministrator staff row so
 * tests have a real staff.id to sign JWTs against — audit_log.user_id has
 * an FK to staff.id, so a fabricated id would fail on any create/update.
 *
 * Migration/seed modules are imported directly (not run via knex's own
 * `migrations.directory` file loader) so they go through Vitest's TS
 * transform pipeline like any other test import, rather than depending on
 * a separate TS loader being registered for knex's own dynamic requires.
 */
export default async function setup() {
  const connection =
    process.env.DATABASE_URL ?? 'postgres://hms:hms@localhost:5432/hms_test';

  const db = knexFactory({ client: 'pg', connection });

  if (!(await db.schema.hasTable('patients'))) {
    await upInitialSchema(db);
  }
  if (!(await db.schema.hasTable('id_sequences'))) {
    await upIdSequences(db);
  }

  await seedMasterData(db);

  await db('staff')
    .insert({
      staff_id: TEST_ADMIN_STAFF_ID,
      name: 'Integration Test Admin',
      role: 'SystemAdministrator',
    })
    .onConflict('staff_id')
    .merge();

  await db.destroy();
}
