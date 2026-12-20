import { allOf, exists, updateOp, type Cond, type TxItem } from './expr';
import { sk } from './keys';
import type { RepoContext } from './types';

/** Bump campaign revision by one. With `expected`, also require that exact revision and ACTIVE state. */
export function metaBumpOp(ctx: Pick<RepoContext, 'table'>, now: string, expected?: number): TxItem {
  const cond: Cond =
    expected === undefined
      ? exists
      : allOf(
          { expr: '#rev = :rev', names: { '#rev': 'revision' }, values: { ':rev': expected } },
          { expr: '#st = :active', names: { '#st': 'state' }, values: { ':active': 'ACTIVE' } },
        );
  return updateOp(ctx, { sk: sk.meta, increment: { revision: 1 }, set: { updatedAt: now }, cond });
}
