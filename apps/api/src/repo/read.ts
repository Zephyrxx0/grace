import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { AppError } from '../errors';
import { stripKeys } from './items';
import { parseNeedId, pk, sk } from './keys';
import type { Campaign, Item, MetaRow, MovementRow, NeedRow, PlanRow, RepoContext, StockRow, TaskRow } from './types';
import { groupCampaign } from './group';

type ReadCtx = Pick<RepoContext, 'doc' | 'table'>;

async function getRow<T>(ctx: ReadCtx, key: string): Promise<T | null> {
  const out = await ctx.doc.send(
    new GetCommand({ TableName: ctx.table, Key: { PK: pk(), SK: key }, ConsistentRead: true }),
  );
  return out.Item ? stripKeys(out.Item as Item & T) : null;
}

export async function queryCampaignItems(ctx: ReadCtx): Promise<Item[]> {
  const items: Item[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const out = await ctx.doc.send(
      new QueryCommand({
        TableName: ctx.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': pk() },
        ConsistentRead: true,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((out.Items ?? []) as Item[]));
    startKey = out.LastEvaluatedKey;
  } while (startKey);
  return items;
}

export async function loadCampaign(ctx: ReadCtx): Promise<Campaign> {
  const campaign = groupCampaign(await queryCampaignItems(ctx));
  if (!campaign) throw new AppError('NOT_FOUND', 'Campaign is not seeded');
  return campaign;
}

export const getMeta = (ctx: ReadCtx) => getRow<MetaRow>(ctx, sk.meta);
export const getPlan = (ctx: ReadCtx, id: string) => getRow<PlanRow>(ctx, sk.plan(id));
export const getTask = (ctx: ReadCtx, id: string) => getRow<TaskRow>(ctx, sk.task(id));
export const getStock = (ctx: ReadCtx, pointId: string, skuId: string) =>
  getRow<StockRow>(ctx, sk.stock(pointId, skuId));
export const getMovement = (ctx: ReadCtx, id: string) => getRow<MovementRow>(ctx, sk.movement(id));
export const getShelter = (ctx: ReadCtx, id: string) => getRow<{ shelterId: string }>(ctx, sk.shelter(id));

export async function getNeed(ctx: ReadCtx, needId: string): Promise<NeedRow | null> {
  const parsed = parseNeedId(needId);
  return parsed ? getRow<NeedRow>(ctx, sk.need(parsed.shelterId, parsed.sku)) : null;
}

export async function requireMeta(ctx: ReadCtx): Promise<MetaRow> {
  const meta = await getMeta(ctx);
  if (!meta) throw new AppError('NOT_FOUND', 'Campaign is not seeded');
  return meta;
}
