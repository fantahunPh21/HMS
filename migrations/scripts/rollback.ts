import knexFactory from 'knex';
import config from '../knexfile.js';

const db = knexFactory(config);

try {
  const [batch, log] = await db.migrate.rollback();
  if (log.length === 0) {
    console.log('Nothing to roll back.');
  } else {
    console.log(`Rolled back batch ${batch}, ${log.length} migration(s):`);
    for (const name of log) console.log(`  - ${name}`);
  }
} finally {
  await db.destroy();
}
