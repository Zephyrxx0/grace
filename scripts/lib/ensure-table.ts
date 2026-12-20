import { CreateTableCommand, DescribeTableCommand, ResourceNotFoundException } from '@aws-sdk/client-dynamodb';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function tableExists(doc: DynamoDBDocumentClient, tableName: string): Promise<boolean> {
  try {
    await doc.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (e) {
    if (e instanceof ResourceNotFoundException) return false;
    throw e;
  }
}

async function waitUntilActive(doc: DynamoDBDocumentClient, tableName: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const out = await doc.send(new DescribeTableCommand({ TableName: tableName }));
    if (out.Table?.TableStatus === 'ACTIVE') return;
    await sleep(500);
  }
  throw new Error(`Table ${tableName} did not become ACTIVE`);
}

/** Local-only: create the single table if it is missing. */
export async function ensureTable(doc: DynamoDBDocumentClient, tableName: string): Promise<void> {
  if (await tableExists(doc, tableName)) return;
  await doc.send(
    new CreateTableCommand({
      TableName: tableName,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      SSESpecification: { Enabled: true },
    }),
  );
  await waitUntilActive(doc, tableName);
}
