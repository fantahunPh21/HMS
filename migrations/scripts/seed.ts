import knexFactory from 'knex';
import config from '../knexfile.js';

const db = knexFactory(config);

try {
  const [log] = await db.seed.run();
  console.log(`Ran ${log.length} seed file(s):`);
  for (const name of log) console.log(`  - ${name}`);
} finally {
  await db.destroy();
}
