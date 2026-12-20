import { SKUS, type ReceiveStockInput } from '@grace/contracts';
import { applyStockDelta, assertConservation, zeroDelta } from '@grace/domain';
import { AppError } from '../../errors';
import { requireRole } from '../authz';
import { diffFields, updateOp, versionIs } from '../expr';
import { movementId, sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { buildMovement, movementOp } from '../movement';
import { getMovement, getStock, requireMeta } from '../read';
import { commit, withRetry } from '../tx';
import type { Actor } from '../types';
import { toStockRowView } from '../../views/mappers';
import type { Ctx } from './shared';


export function receiveStock(ctx: Ctx, actor: Actor, input: ReceiveStockInput) {
  requireRole(actor, 'COORDINATOR');
  if (!(SKUS as readonly string[]).includes(input.sku)) {
    throw new AppError('INVALID_INPUT', 'Unknown SKU');
  }
  return withRetry(async () => {
    const [stock, meta] = await Promise.all([getStock(ctx, input.pointId, input.sku), requireMeta(ctx)]);
    if (!stock) throw new AppError('NOT_FOUND', 'Unknown collection point');
    const now = ctx.now();
    const id = movementId.stock(input.requestId);
    const next = {
      ...applyStockDelta(stock, { available: input.quantity }, now),
      receivedTotal: stock.receivedTotal + input.quantity,
    };
    assertConservation(next);
    const movement = buildMovement(ctx, actor, {
      id, type: 'RECEIVE_STOCK', pointId: stock.pointId, sku: stock.sku, quantity: input.quantity,
      deltas: zeroDelta({ available: input.quantity }), requestId: input.requestId, note: input.reason,
    });
    return commit(ctx, {
      items: [
        updateOp(ctx, { sk: sk.stock(stock.pointId, stock.sku), set: diffFields(stock, { ...stock, ...next }), cond: versionIs(stock.version) }),
        movementOp(ctx, movement),
        metaBumpOp(ctx, now),
      ],
      result: { stock: toStockRowView({ ...stock, ...next }), movement, revision: meta.revision + 1 },
      classify: async () => {
        if (await getMovement(ctx, id)) throw new AppError('DUPLICATE_REQUEST', 'This request was already processed');
        throw new AppError('VERSION_CONFLICT', 'Stock changed; refresh and retry');
      },
    });
  });
}
