import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DomainError } from '@grace/domain';
import { AppError } from '../errors';
import * as cmd from './commands';
import * as read from './read';
import type { Actor, RepoContext } from './types';

export type RepositoryOptions = {
  tableName: string;
  docClient: DynamoDBDocumentClient;
  now?: () => string;
  newId?: () => string;
};

/** Domain failures surface to callers as AppError with the same code. */
async function translate<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) throw new AppError(e.code, e.message, e.details);
    throw e;
  }
}

export function createRepository(opts: RepositoryOptions) {
  const ctx: RepoContext = {
    doc: opts.docClient,
    table: opts.tableName,
    now: opts.now ?? (() => new Date().toISOString()),
    newId: opts.newId ?? (() => crypto.randomUUID()),
  };
  const run = <T>(fn: () => Promise<T>) => translate(async () => fn());
  return {
    loadCampaign: () => read.loadCampaign(ctx),
    getMeta: () => read.getMeta(ctx),
    getPlan: (id: string) => read.getPlan(ctx, id),
    getTask: (id: string) => read.getTask(ctx, id),
    getNeed: (id: string) => read.getNeed(ctx, id),
    getStock: (pointId: string, sku: string) => read.getStock(ctx, pointId, sku),
    receiveStock: (a: Actor, i: Parameters<typeof cmd.receiveStock>[2]) => run(() => cmd.receiveStock(ctx, a, i)),
    createNeed: (a: Actor, i: Parameters<typeof cmd.createNeed>[2]) => run(async () => cmd.createNeed(ctx, a, i)),
    patchNeed: (a: Actor, id: string, i: Parameters<typeof cmd.patchNeed>[3]) => run(async () => cmd.patchNeed(ctx, a, id, i)),
    createPlan: (a: Actor, i: Parameters<typeof cmd.createPlan>[2]) => run(() => cmd.createPlan(ctx, a, i)),
    approvePlan: (a: Actor, id: string, i: Parameters<typeof cmd.approvePlan>[3]) => run(async () => cmd.approvePlan(ctx, a, id, i)),
    claimTask: (a: Actor, id: string, i: Parameters<typeof cmd.claimTask>[3]) => run(async () => cmd.claimTask(ctx, a, id, i)),
    pickupTask: (a: Actor, id: string, i: Parameters<typeof cmd.pickupTask>[3]) => run(async () => cmd.pickupTask(ctx, a, id, i)),
    receiveTask: (a: Actor, id: string, i: Parameters<typeof cmd.receiveTask>[3]) => run(async () => cmd.receiveTask(ctx, a, id, i)),
    cancelTask: (a: Actor, id: string, i: Parameters<typeof cmd.cancelTask>[3]) => run(async () => cmd.cancelTask(ctx, a, id, i)),
    resolveTask: (a: Actor, id: string, i: Parameters<typeof cmd.resolveTask>[3]) => run(async () => cmd.resolveTask(ctx, a, id, i)),
  };
}

export type Repository = ReturnType<typeof createRepository>;
export type { Actor } from './types';
