import { describe, expect, it } from 'vitest';
import {
  assertConservation, coordinator, expectCode, needOf, repo, revision, shelterA, shelterB, stockOf, useFreshCampaign, uuid,
} from './helpers';

useFreshCampaign();

describe('receiveStock', () => {
  it('T01 adds stock, writes a movement and bumps the revision', async () => {
    const before = await stockOf('point-north', 'blanket');
    const res = await repo.receiveStock(coordinator, { pointId: 'point-north', sku: 'blanket', quantity: 20, requestId: uuid() });
    const after = await stockOf('point-north', 'blanket');
    expect(after).toMatchObject({ available: 100, receivedTotal: 100, version: before.version + 1 });
    expect(res.movement).toMatchObject({ type: 'RECEIVE_STOCK', quantity: 20 });
    expect(await revision()).toBe(2);
    await assertConservation();
  });

  it('T11-style replay of a stock requestId is DUPLICATE_REQUEST', async () => {
    const input = { pointId: 'point-north', sku: 'blanket', quantity: 5, requestId: uuid() };
    await repo.receiveStock(coordinator, input);
    await expectCode(repo.receiveStock(coordinator, input), 'DUPLICATE_REQUEST');
    expect((await stockOf('point-north', 'blanket')).available).toBe(85);
  });

  it('rejects unknown sku and point', async () => {
    await expectCode(repo.receiveStock(coordinator, { pointId: 'point-north', sku: 'sock', quantity: 1, requestId: uuid() }), 'INVALID_INPUT');
    await expectCode(repo.receiveStock(coordinator, { pointId: 'nowhere', sku: 'blanket', quantity: 1, requestId: uuid() }), 'NOT_FOUND');
  });

  it('T18 concurrent receipts never lose units or break conservation', async () => {
    const send = (q: number) => repo.receiveStock(coordinator, { pointId: 'point-south', sku: 'jacket', quantity: q, requestId: uuid() });
    const results = await Promise.allSettled([send(10), send(7)]);
    let landed = 0;
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') landed += i === 0 ? 10 : 7;
      else expect((r.reason as { code: string }).code).toBe('VERSION_CONFLICT');
    });
    expect(landed).toBeGreaterThan(0);
    expect((await stockOf('point-south', 'jacket')).available).toBe(12 + landed);
    await send(3);
    expect((await stockOf('point-south', 'jacket')).available).toBe(12 + landed + 3);
    await assertConservation();
  });
});

describe('needs', () => {
  it('creates a missing need, rejects duplicates and cross-shelter creation', async () => {
    const created = await repo.createNeed(coordinator, { shelterId: 'shelter-c', sku: 'jacket', requested: 12 });
    expect(created).toMatchObject({ actionable: 12, overCommitted: false, revision: 2 });
    await expectCode(repo.createNeed(coordinator, { shelterId: 'shelter-c', sku: 'jacket', requested: 1 }), 'INVALID_TRANSITION');
    await expectCode(repo.createNeed(shelterA, { shelterId: 'shelter-b', sku: 'jacket', requested: 1 }), 'FORBIDDEN');
    await expectCode(repo.createNeed(coordinator, { sku: 'jacket', requested: 1 }), 'INVALID_INPUT');
  });

  it('uses the operator\'s own shelter and reports an existing need', async () => {
    const res = await repo.createNeed(shelterA, { sku: 'jacket', requested: 3 }).catch((e) => e);
    expect(res.code).toBe('INVALID_TRANSITION');
  });

  it('patches a need with optimistic versioning', async () => {
    const need = await needOf('shelter-a', 'blanket');
    const res = await repo.patchNeed(shelterA, need.needId, { requested: 80, expectedVersion: need.version });
    expect(res.impact).toMatchObject({ previousActionable: 100, newActionable: 80 });
    await expectCode(repo.patchNeed(shelterA, need.needId, { requested: 70, expectedVersion: need.version }), 'VERSION_CONFLICT');
    await expectCode(repo.patchNeed(shelterB, need.needId, { requested: 70, expectedVersion: 2 }), 'FORBIDDEN');
    await expectCode(repo.patchNeed(coordinator, 'shelter-a__sock', { requested: 1, expectedVersion: 1 }), 'NOT_FOUND');
  });
});
