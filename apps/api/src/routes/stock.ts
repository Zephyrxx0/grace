import { receiveStockRequest } from '@grace/contracts';
import { ok } from '../http';
import { parseBody } from '../parse';
import { requireRole } from '../repo/authz';
import { fixtureLookup } from '../views/lookup';
import { toMovementView } from '../views/mappers';
import { requireActor, route } from './types';

export const stockRoutes = [
  route('POST', '/v1/stock/receive', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'COORDINATOR');
    const input = parseBody(ctx.req.rawBody, receiveStockRequest);
    const result = await ctx.deps.repo.receiveStock(actor, input);
    const data = { stock: result.stock, movement: toMovementView(result.movement, fixtureLookup()), revision: result.revision };
    return ok(data, { revision: result.revision, asOf: ctx.deps.now() });
  }),
];
