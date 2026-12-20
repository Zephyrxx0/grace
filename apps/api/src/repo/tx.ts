import { TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { AppError } from '../errors';
import type { TxItem } from './expr';
import type { RepoContext } from './types';

/** Concurrent transactions touched the same item; the whole command may be re-run once. */
export class TxConflict extends Error {}
/** A condition expression failed: a business outcome to classify, never retried. */
export class TxConditionFailed extends Error {}

type Reason = { Code?: string };

function translateTxError(e: unknown): never {
  const err = e as { name?: string; CancellationReasons?: Reason[] };
  if (err.name === 'TransactionCanceledException') {
    const reasons = err.CancellationReasons ?? [];
    if (reasons.some((r) => r.Code === 'TransactionConflict')) throw new TxConflict();
    throw new TxConditionFailed();
  }
  if (err.name === 'TransactionConflictException') throw new TxConflict();
  throw e;
}

export async function sendTx(ctx: Pick<RepoContext, 'doc'>, items: TxItem[]): Promise<void> {
  try {
    await ctx.doc.send(new TransactWriteCommand({ TransactItems: items }));
  } catch (e) {
    translateTxError(e);
  }
}

/** Send a single conditional Update (used by claim). */
export async function sendUpdate(ctx: Pick<RepoContext, 'doc'>, item: TxItem): Promise<void> {
  try {
    await ctx.doc.send(new UpdateCommand(item.Update as ConstructorParameters<typeof UpdateCommand>[0]));
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') throw new TxConditionFailed();
    throw e;
  }
}

/** Everything a command prepared: writes, its result, and how to explain a failed condition. */
export type Prepared<T> = {
  items: TxItem[];
  result: T;
  classify: () => Promise<never>;
  single?: boolean;
};

export async function commit<T>(ctx: Pick<RepoContext, 'doc'>, p: Prepared<T>): Promise<T> {
  try {
    if (p.single) await sendUpdate(ctx, p.items[0] as TxItem);
    else await sendTx(ctx, p.items);
  } catch (e) {
    if (e instanceof TxConditionFailed) return p.classify();
    throw e;
  }
  return p.result;
}

/** Re-run the whole logical command once when transactions conflict. */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (first) {
    if (!(first instanceof TxConflict)) throw first;
  }
  try {
    return await fn();
  } catch (second) {
    if (second instanceof TxConflict) {
      throw new AppError('VERSION_CONFLICT', 'Concurrent update in progress; please retry');
    }
    throw second;
  }
}
