import { compareText } from '@grace/domain';
import { stripKeys } from './items';
import type { Campaign, Item, MetaRow, MovementRow, NeedRow, PlanRow, PointRow, ShelterRow, StockRow, TaskRow } from './types';

const rows = <T>(items: Item[], prefix: string): T[] =>
  items.filter((i) => i.SK.startsWith(prefix)).map((i) => stripKeys(i) as T);

const byKey = <T>(...keys: ((x: T) => string | number)[]) => (a: T, b: T) => {
  for (const k of keys) {
    const x = k(a);
    const y = k(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : compareText(String(x), String(y));
    if (c !== 0) return c;
  }
  return 0;
};

/** Group raw partition items into a deterministically sorted snapshot, or null if unseeded. */
export function groupCampaign(items: Item[]): Campaign | null {
  const meta = items.find((i) => i.SK === 'META');
  if (!meta) return null;
  return {
    meta: stripKeys(meta) as MetaRow,
    points: rows<PointRow>(items, 'POINT#').sort(byKey((p) => p.order)),
    shelters: rows<ShelterRow>(items, 'SHELTER#').sort(byKey((s) => s.order)),
    stocks: rows<StockRow>(items, 'STOCK#').sort(byKey((s) => s.pointId, (s) => s.sku)),
    needs: rows<NeedRow>(items, 'NEED#').sort(byKey((n) => n.shelterId, (n) => n.sku)),
    plans: rows<PlanRow>(items, 'PLAN#').sort(byKey((p) => p.createdAt, (p) => p.planId)),
    tasks: rows<TaskRow>(items, 'TASK#').sort(byKey((t) => t.taskId)),
    movements: rows<MovementRow>(items, 'MOVE#').sort(byKey((m) => m.occurredAt, (m) => m.movementId)),
  };
}
