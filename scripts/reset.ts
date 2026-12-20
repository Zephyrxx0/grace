import { createDocClient } from '../apps/api/src/repo/client';
import { ensureTable } from './lib/ensure-table';
import { scriptEnv } from './lib/env';
import { deleteCampaignItems, seedCampaign } from './lib/seed-core';

const env = scriptEnv();
if (env.appEnv === 'demo' || !env.endpoint) {
  console.error('reset is local-only: requires DYNAMODB_ENDPOINT and APP_ENV other than demo/production');
  process.exit(1);
}
const doc = createDocClient({ endpoint: env.endpoint, region: env.region });
await ensureTable(doc, env.tableName);
const deleted = await deleteCampaignItems(doc, env.tableName);
const seeded = await seedCampaign(doc, env.tableName);
console.log(`Reset ${env.tableName}: deleted ${deleted}, seeded ${seeded}.`);
