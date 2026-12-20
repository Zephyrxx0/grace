import { PERSONAS } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { buildActivity, buildBoard, buildShelter, buildVolunteerTasks } from '../../apps/api/src/views';
import { approvePlanFor, coordinator, repo, useFreshCampaign, uuid } from './helpers';

useFreshCampaign();

describe('views smoke', () => {
  it('builds the seeded board', async () => {
    const board = buildBoard(await repo.loadCampaign(), PERSONAS);
    expect(board.points).toHaveLength(2);
    expect(board.shelters.map((s) => s.needs.length)).toEqual([2, 2, 1]);
    expect(board.summaryBySku.map((s) => [s.sku, s.available, s.requested])).toEqual([
      ['blanket', 120, 300],
      ['jacket', 30, 35],
    ]);
    expect(board.plans).toEqual({ latestDraft: null, latestApproved: null });
    expect(board.activity).toHaveLength(4);
  });

  it('derives DRAFT then STALE from the revision', async () => {
    await repo.createPlan(coordinator, {});
    expect(buildBoard(await repo.loadCampaign(), PERSONAS).plans.latestDraft?.effectiveStatus).toBe('DRAFT');
    await repo.receiveStock(coordinator, { pointId: 'point-north', sku: 'jacket', quantity: 1, requestId: uuid() });
    expect(buildBoard(await repo.loadCampaign(), PERSONAS).plans.latestDraft?.effectiveStatus).toBe('STALE');
  });

  it('shows tasks, activity, shelter explanations and volunteer lists', async () => {
    await approvePlanFor('blanket');
    const c = await repo.loadCampaign();
    const board = buildBoard(c, PERSONAS);
    expect(board.plans.latestApproved?.effectiveStatus).toBe('APPROVED');
    expect(board.tasks).toHaveLength(3);
    expect(board.tasks[0]?.shelterName).toBeTruthy();
    expect(buildActivity(c, PERSONAS, 2)).toHaveLength(2);
    const shelter = buildShelter(c, PERSONAS, 'shelter-a');
    expect(shelter.tasks.every((t) => t.shelterId === 'shelter-a')).toBe(true);
    expect(shelter.explanation?.rows.every((r) => r.shelterId === 'shelter-a')).toBe(true);
    const vols = buildVolunteerTasks(c, PERSONAS, 'vol-1');
    expect(vols.open).toHaveLength(3);
    expect(vols.open[0]?.distanceKm).toBe(2);
    expect(vols.mine).toEqual([]);
  });
});
