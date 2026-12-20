import { describe, expect, it } from 'vitest';
import type { PlanView } from '@grace/contracts';
import { planFixture } from './plan-fixture';
import { LABEL_GAP, buildRouteLanes, laneLabel, layoutRoutes, quantitiesText, separateLabels, type LabelBox, type RouteLane } from './route-layout';

describe('buildRouteLanes', () => {
  it('groups bundles by lane with per-SKU totals and distances from laneDistances', () => {
    const { lanes, points, shelters } = buildRouteLanes(planFixture);
    expect(lanes).toHaveLength(4);
    const l = lanes.find((x) => x.pointId === 'p1' && x.shelterId === 'shelter-a')!;
    expect(l.quantities).toEqual([{ sku: 'blanket', quantity: 40 }, { sku: 'jacket', quantity: 10 }]);
    expect(quantitiesText(l)).toBe('40 Blankets · 10 Jackets');
    expect(lanes.map((x) => x.distanceKm)).toEqual([2, 5, 6, 3]);
    expect(points).toEqual(['p1', 'p2']);
    expect(shelters).toEqual(['shelter-a', 'shelter-b', 'shelter-c']);
  });

  it('uses null when distances are empty or undefined', () => {
    for (const laneDistances of [[], undefined]) {
      const plan = { ...planFixture, laneDistances } as unknown as PlanView;
      expect(buildRouteLanes(plan).lanes.every((l) => l.distanceKm === null)).toBe(true);
    }
  });

  it('returns nothing for an empty plan and keeps layout inside the viewBox', () => {
    expect(buildRouteLanes({ ...planFixture, bundles: [] }).lanes).toEqual([]);
    const lanes = buildRouteLanes(planFixture);
    const g = layoutRoutes(lanes);
    expect(g.geometry).toHaveLength(4);
    expect(g.geometry.every((x) => x.y1 >= 0 && x.y2 <= g.height && x.labelY <= g.height)).toBe(true);
  });
});

describe('label separation', () => {
  const overlap = (a: LabelBox, b: LabelBox) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < LABEL_GAP - 1e-9;

  it('moves overlapping labels apart and leaves clear ones alone', () => {
    const moved = separateLabels([{ x: 100, y: 50, width: 80 }, { x: 110, y: 52, width: 90 }, { x: 100, y: 200, width: 80 }]);
    expect(overlap(moved[0]!, moved[1]!)).toBe(false);
    expect(moved[2]).toEqual({ x: 100, y: 200, width: 80 });
  });

  it('is deterministic and does not mutate its input', () => {
    const input = [{ x: 100, y: 50, width: 80 }, { x: 100, y: 50, width: 80 }];
    expect(separateLabels(input)).toEqual(separateLabels(input));
    expect(input[1]).toEqual({ x: 100, y: 50, width: 80 });
  });

  it('keeps every lane label of the converging fixture plan apart', () => {
    const lanes: RouteLane[] = [
      lane('point-north', 'shelter-a', 2, [['blanket', 40], ['jacket', 15]]),
      lane('point-south', 'shelter-b', 3, [['blanket', 40], ['jacket', 12]]),
      lane('point-north', 'shelter-c', 9, [['blanket', 40]]),
      lane('point-north', 'shelter-b', 5, [['jacket', 3]]),
    ];
    const { geometry } = layoutRoutes({ lanes, points: ['point-north', 'point-south'], shelters: ['shelter-a', 'shelter-b', 'shelter-c'] });
    const boxes = geometry.map((g, i) => ({ x: g.labelX, y: g.labelY, width: laneLabel(lanes[i]!).length * 8 * 0.55 }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i]!, boxes[j]!)).toBe(false);
  });
});

function lane(pointId: string, shelterId: string, km: number, q: [string, number][]): RouteLane {
  return { pointId, shelterId, bundles: [], distanceKm: km, quantities: q.map(([sku, quantity]) => ({ sku, quantity })) };
}
