import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { DISTANCES } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { planItem } from '../../apps/api/src/repo/items';
import { approvePlanFor, coordinator, doc, repo, TABLE, useFreshCampaign } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

useFreshCampaign();

const laneKey = (l: { pointId: string; shelterId: string }) => `${l.pointId}|${l.shelterId}`;

describe('plan lane distances', () => {
  it('has exactly one row per transfer lane, equal to the campaign distances', async () => {
    const plan = await repo.createPlan(coordinator, {});
    const transferLanes = new Set(plan.transfers.map(laneKey));
    expect(plan.laneDistances.map(laneKey).sort()).toEqual([...transferLanes].sort());
    expect(new Set(plan.laneDistances.map(laneKey)).size).toBe(plan.laneDistances.length);
    for (const lane of plan.laneDistances) {
      expect(lane.distanceKm).toBe(DISTANCES[lane.pointId]?.[lane.shelterId]);
    }
    // north->Oak and south->Maple are shared by blankets and jackets, so 6 bundles use 4 lanes.
    expect(plan.laneDistances).toHaveLength(4);
  });

  it('is persisted and unchanged after approval', async () => {
    const draft = await repo.createPlan(coordinator, { sku: 'blanket' });
    const approved = await repo.approvePlan(coordinator, draft.planId, { expectedRevision: draft.inputRevision });
    expect(approved.plan.laneDistances).toEqual(draft.laneDistances);
    const stored = await repo.getPlan(draft.planId);
    expect(stored?.laneDistances).toEqual(draft.laneDistances);
  });

  it('is empty for a plan with no transfers', async () => {
    await approvePlanFor('blanket');
    const empty = await repo.createPlan(coordinator, { sku: 'blanket' });
    expect(empty.transfers).toEqual([]);
    expect(empty.laneDistances).toEqual([]);
  });

  it('reads a legacy plan row without the field as having no lane distances', async () => {
    const draft = await repo.createPlan(coordinator, { sku: 'blanket' });
    const { laneDistances: _drop, ...legacy } = (await repo.getPlan(draft.planId))!;
    void _drop;
    // A far-future createdAt makes this the latest draft, so the board returns it.
    const row = { ...legacy, planId: 'plan-legacy', createdAt: '2999-01-01T00:00:00.000Z' };
    await doc.send(new PutCommand({ TableName: TABLE, Item: planItem(row as never) }));
    const board = bodyOf(await call('GET', '/v1/board', { token: await tokenFor('coordinator') })).data;
    expect(board.plans.latestDraft.planId).toBe('plan-legacy');
    expect(board.plans.latestDraft.laneDistances).toEqual([]);
  });
});
