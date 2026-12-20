import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { pk } from './keys';
import type { Item, RepoContext } from './types';

export type TxItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

/** A DynamoDB condition with its own placeholder names/values. */
export type Cond = { expr: string; names: Record<string, string>; values: Record<string, unknown> };

export const versionIs = (version: number): Cond => ({
  expr: '#cv = :cv',
  names: { '#cv': 'version' },
  values: { ':cv': version },
});

export const notExists: Cond = { expr: 'attribute_not_exists(PK)', names: {}, values: {} };
export const exists: Cond = { expr: 'attribute_exists(PK)', names: {}, values: {} };

export function allOf(...conds: Cond[]): Cond {
  return {
    expr: conds.map((c) => `(${c.expr})`).join(' AND '),
    names: Object.assign({}, ...conds.map((c) => c.names)),
    values: Object.assign({}, ...conds.map((c) => c.values)),
  };
}

/** Fields of `after` whose values differ from `before` (shallow, JSON-compared). */
export function diffFields<T extends object>(before: T, after: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(after)) {
    if (JSON.stringify((before as Record<string, unknown>)[key]) !== JSON.stringify(value)) out[key] = value;
  }
  return out;
}

type UpdateSpec = {
  sk: string;
  set?: Record<string, unknown>;
  increment?: Record<string, number>;
  cond: Cond;
};

export function updateOp(ctx: Pick<RepoContext, 'table'>, spec: UpdateSpec): TxItem {
  const names: Record<string, string> = { ...spec.cond.names };
  const values: Record<string, unknown> = { ...spec.cond.values };
  const parts: string[] = [];
  for (const [k, v] of Object.entries(spec.set ?? {})) {
    names[`#s_${k}`] = k;
    values[`:s_${k}`] = v;
    parts.push(`#s_${k} = :s_${k}`);
  }
  for (const [k, v] of Object.entries(spec.increment ?? {})) {
    names[`#i_${k}`] = k;
    values[`:i_${k}`] = v;
    parts.push(`#i_${k} = #i_${k} + :i_${k}`);
  }
  return {
    Update: {
      TableName: ctx.table,
      Key: { PK: pk(), SK: spec.sk },
      UpdateExpression: `SET ${parts.join(', ')}`,
      ConditionExpression: spec.cond.expr,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    },
  };
}

export function putOp(ctx: Pick<RepoContext, 'table'>, item: Item, cond: Cond = notExists): TxItem {
  return {
    Put: {
      TableName: ctx.table,
      Item: item,
      ConditionExpression: cond.expr,
      ...(Object.keys(cond.names).length ? { ExpressionAttributeNames: cond.names } : {}),
      ...(Object.keys(cond.values).length ? { ExpressionAttributeValues: cond.values } : {}),
    },
  };
}
