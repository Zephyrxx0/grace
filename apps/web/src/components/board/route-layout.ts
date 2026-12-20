import type { PlanView } from '@grace/contracts';
import { skuLabel } from '@/lib/format';

export type RouteNames = { point: (id: string) => string; shelter: (id: string) => string };
export type LaneBundle = { index: number; sku: string; quantity: number };
export type RouteLane = {
  pointId: string;
  shelterId: string;
  bundles: LaneBundle[];
  /** Quantity per SKU; SKUs are never summed together. */
  quantities: { sku: string; quantity: number }[];
  distanceKm: number | null;
};
export type RouteLanes = { lanes: RouteLane[]; points: string[]; shelters: string[] };

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const key = (pointId: string, shelterId: string) => `${pointId}|${shelterId}`;

function sumBySku(bundles: LaneBundle[]) {
  const totals = new Map<string, number>();
  for (const b of bundles) totals.set(b.sku, (totals.get(b.sku) ?? 0) + b.quantity);
  return [...totals].map(([sku, quantity]) => ({ sku, quantity }));
}

/** Groups bundles into lanes. Distances come only from `plan.laneDistances` (null when absent). */
export function buildRouteLanes(plan: PlanView): RouteLanes {
  const distances = new Map<string, number>();
  for (const d of plan.laneDistances ?? []) distances.set(key(d.pointId, d.shelterId), d.distanceKm);
  const grouped = new Map<string, RouteLane>();
  for (const b of plan.bundles ?? []) {
    const k = key(b.pointId, b.shelterId);
    const lane = grouped.get(k) ?? { pointId: b.pointId, shelterId: b.shelterId, bundles: [], quantities: [], distanceKm: distances.get(k) ?? null };
    lane.bundles.push({ index: b.index, sku: b.sku, quantity: b.quantity });
    grouped.set(k, lane);
  }
  const lanes = [...grouped.values()].map((l) => ({ ...l, quantities: sumBySku(l.bundles) }));
  return {
    lanes,
    points: [...new Set(lanes.map((l) => l.pointId))].sort(byId),
    shelters: [...new Set(lanes.map((l) => l.shelterId))].sort(byId),
  };
}

/** e.g. "40 Blankets · 15 Jackets" */
export const quantitiesText = (l: RouteLane) => l.quantities.map((q) => `${q.quantity} ${skuLabel(q.sku)}`).join(' · ');
export const distanceText = (l: RouteLane) => (l.distanceKm === null ? 'distance unavailable' : `${l.distanceKm} km`);

export const VIEW_W = 360;
export const NODE_W = 96;
const ROW_H = 44;
const PAD = 26;

/** Y centre of node `i` in a column of `count` nodes, centred against the taller column. */
export function nodeY(i: number, count: number, rows: number): number {
  return PAD + ((rows - count) * ROW_H) / 2 + i * ROW_H;
}

export type LaneGeometry = { x1: number; y1: number; x2: number; y2: number; labelX: number; labelY: number };

const LABEL_FONT = 8;
/** Vertical clearance between two labels that overlap horizontally. */
export const LABEL_GAP = 11;

export const laneLabel = (l: RouteLane) => `${quantitiesText(l)} · ${distanceText(l)}`;
/** Rough rendered width of a label in viewBox units (average glyph ≈ 0.55 em). */
const labelWidth = (text: string) => text.length * LABEL_FONT * 0.55;

export type LabelBox = { x: number; y: number; width: number };

/**
 * Nudge labels down until no two overlapping-in-x labels sit closer than `gap` vertically.
 * Pure and deterministic: labels are settled top to bottom, ties by input order.
 */
export function separateLabels(boxes: LabelBox[], gap = LABEL_GAP): LabelBox[] {
  const placed: LabelBox[] = [];
  const order = boxes.map((_, i) => i).sort((a, b) => (boxes[a] as LabelBox).y - (boxes[b] as LabelBox).y || a - b);
  const out = boxes.map((b) => ({ ...b }));
  for (const i of order) {
    const box = out[i] as LabelBox;
    let moved = true;
    while (moved) {
      moved = false;
      for (const other of placed) {
        const overlapsX = Math.abs(other.x - box.x) < (other.width + box.width) / 2;
        if (overlapsX && Math.abs(other.y - box.y) < gap) { box.y = other.y + gap; moved = true; }
      }
    }
    placed.push(box);
  }
  return out;
}

export function layoutRoutes({ lanes, points, shelters }: RouteLanes) {
  const rows = Math.max(points.length, shelters.length, lanes.length > 4 ? Math.ceil(lanes.length / 1.5) : 1);
  const baseHeight = PAD * 2 + (rows - 1) * ROW_H;
  const x1 = NODE_W;
  const x2 = VIEW_W - NODE_W;
  const geometry: LaneGeometry[] = lanes.map((l, i) => {
    const y1 = nodeY(points.indexOf(l.pointId), points.length, rows);
    const y2 = nodeY(shelters.indexOf(l.shelterId), shelters.length, rows);
    const t = i % 2 === 0 ? 0.4 : 0.6;
    return { x1, y1, x2, y2, labelX: x1 + (x2 - x1) * t, labelY: y1 + (y2 - y1) * t };
  });
  const boxes = separateLabels(geometry.map((g, i) => ({ x: g.labelX, y: g.labelY, width: labelWidth(laneLabel(lanes[i] as RouteLane)) })));
  const separated = geometry.map((g, i) => ({ ...g, labelY: (boxes[i] as LabelBox).y }));
  const lowestLabel = Math.max(...separated.map((g) => g.labelY), 0);
  return { height: Math.max(baseHeight, lowestLabel + PAD / 2), geometry: separated, pointY: points.map((_, i) => nodeY(i, points.length, rows)), shelterY: shelters.map((_, i) => nodeY(i, shelters.length, rows)) };
}
