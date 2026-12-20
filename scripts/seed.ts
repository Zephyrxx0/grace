import { createDocClient } from '../apps/api/src/repo/client';
import { ensureTable, tableExists } from './lib/ensure-table';
import { scriptEnv } from './lib/env';
import { seedCampaign } from './lib/seed-core';

const env = scriptEnv();
const doc = createDocClient({ endpoint: env.endpoint, region: env.region });

if (env.endpoint) {
  await ensureTable(doc, env.tableName);
} else if (!(await tableExists(doc, env.tableName))) {
  console.error(`Table ${env.tableName} does not exist. Deploy the stack first.`);
  process.exit(1);
}
const count = await seedCampaign(doc, env.tableName);
console.log(`Seeded ${count} items into ${env.tableName} (${env.appEnv}).`);
