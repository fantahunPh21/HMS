import knexFactory from 'knex';
import config from '../knexfile.js';

const db = knexFactory(config);

try {
  const [batch, log] = await db.migrate.latest();
  if (log.length === 0) {
    console.log('Already up to date.');
  } else {
    console.log(`Batch ${batch} ran ${log.length} migration(s):`);
    for (const name of log) console.log(`  - ${name}`);
  }
} finally {
  await db.destroy();
}
