import { BatchWriteCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { buildSeedItems } from '../../apps/api/src/seed-fixture';
import { queryCampaignItems } from '../../apps/api/src/repo/read';

type WriteRequest = NonNullable<ConstructorParameters<typeof BatchWriteCommand>[0]['RequestItems']>[string][number];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chunk = <T>(xs: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

async function batchWrite(doc: DynamoDBDocumentClient, table: string, requests: WriteRequest[]): Promise<void> {
  for (const group of chunk(requests, 25)) {
    let pending: WriteRequest[] = group;
    for (let attempt = 0; pending.length > 0; attempt++) {
      if (attempt > 8) throw new Error('BatchWrite kept returning unprocessed items');
      const out = await doc.send(new BatchWriteCommand({ RequestItems: { [table]: pending } }));
      pending = out.UnprocessedItems?.[table] ?? [];
      if (pending.length > 0) await sleep(50 * 2 ** attempt);
    }
  }
}

/** Idempotent: Put overwrites the fixture rows. Returns the number of items written. */
export async function seedCampaign(doc: DynamoDBDocumentClient, table: string, now = new Date().toISOString()): Promise<number> {
  const items = buildSeedItems(now);
  await batchWrite(doc, table, items.map((Item) => ({ PutRequest: { Item } })));
  return items.length;
}

/** Deletes only items under the campaign partition. Returns the number deleted. */
export async function deleteCampaignItems(doc: DynamoDBDocumentClient, table: string): Promise<number> {
  const items = await queryCampaignItems({ doc, table });
  await batchWrite(doc, table, items.map((i) => ({ DeleteRequest: { Key: { PK: i.PK, SK: i.SK } } })));
  return items.length;
}
