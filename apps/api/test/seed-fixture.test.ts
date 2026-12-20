import { STOCK } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { buildSeedCampaign, buildSeedItems } from '../src/seed-fixture';
import { movementId } from '../src/repo/keys';

const NOW = '2025-01-01T12:00:00.000Z';

describe('seed fixture', () => {
  it('has 19 items: meta, 2 points, 3 shelters, 4 stock, 5 needs, 4 opening movements', () => {
    const items = buildSeedItems(NOW);
    expect(items).toHaveLength(19);
    expect(new Set(items.map((i) => i.SK)).size).toBe(19);
  });

  it('is deterministic for the same seed time', () => {
    expect(buildSeedItems(NOW)).toEqual(buildSeedItems(NOW));
  });

  it('adds one opening RECEIVE_STOCK movement per stock row with descriptive deltas only', () => {
    const { movements } = buildSeedCampaign(NOW);
    expect(movements).toHaveLength(4);
    for (const row of STOCK) {
      const m = movements.find((x) => x.pointId === row.pointId && x.sku === row.sku)!;
      expect(m).toMatchObject({ type: 'RECEIVE_STOCK', actorId: 'coordinator', actorRole: 'COORDINATOR', quantity: row.receivedTotal });
      expect(m.bucketDeltas).toEqual({ available: row.receivedTotal, reserved: 0, inTransit: 0, delivered: 0, lost: 0 });
      expect(m.note).toMatch(/opening stock/i);
    }
  });

  it('uses opening ids that cannot collide with command movement ids', () => {
    const ids = buildSeedCampaign(NOW).movements.map((m) => m.movementId);
    expect(new Set(ids).size).toBe(4);
    const commandShapes = [movementId.stock('x'), movementId.approve('x'), movementId.pickup('x'), movementId.receive('x')];
    for (const id of ids) {
      expect(id.startsWith('opening-stock-')).toBe(true);
      expect(commandShapes.some((c) => id.startsWith(c.split('x')[0] as string))).toBe(false);
    }
  });

  it('staggers timestamps before the meta time and leaves stock and needs unchanged', () => {
    const c = buildSeedCampaign(NOW);
    const times = c.movements.map((m) => m.occurredAt);
    expect(new Set(times).size).toBe(4);
    for (const t of times) expect(t < c.meta.updatedAt).toBe(true);
    expect(c.meta).toMatchObject({ updatedAt: NOW, revision: 1 });
    expect(c.stocks.map((s) => s.available)).toEqual(STOCK.map((s) => s.available));
    expect(c.needs.every((n) => n.createdAt === n.updatedAt && n.createdAt < NOW)).toBe(true);
    expect(new Set(c.needs.map((n) => n.createdAt)).size).toBe(5);
  });
});
