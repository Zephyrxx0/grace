import { pk, sk } from './keys';
import type { Campaign, Item, Keyed, MetaRow, MovementRow, NeedRow, PlanRow, PointRow, ShelterRow, StockRow, TaskRow } from './types';

export function stripKeys<T>(item: Keyed & T): T {
  const { PK: _pk, SK: _sk, ...rest } = item;
  void _pk;
  void _sk;
  return rest as T;
}

const keyed = <T extends object>(row: T, key: string): Item => ({ PK: pk(), SK: key, ...row });

export const metaItem = (r: MetaRow) => keyed(r, sk.meta);
export const pointItem = (r: PointRow) => keyed(r, sk.point(r.pointId));
export const shelterItem = (r: ShelterRow) => keyed(r, sk.shelter(r.shelterId));
export const stockItem = (r: StockRow) => keyed(r, sk.stock(r.pointId, r.sku));
export const needItem = (r: NeedRow) => keyed(r, sk.need(r.shelterId, r.sku));
export const planItem = (r: PlanRow) => keyed(r, sk.plan(r.planId));
export const taskItem = (r: TaskRow) => keyed(r, sk.task(r.taskId));
export const movementItem = (r: MovementRow) => keyed(r, sk.movement(r.movementId));

/** Flatten a snapshot back to DynamoDB items (used by seeding). */
export function campaignItems(c: Campaign): Item[] {
  return [
    metaItem(c.meta),
    ...c.points.map(pointItem),
    ...c.shelters.map(shelterItem),
    ...c.stocks.map(stockItem),
    ...c.needs.map(needItem),
    ...c.plans.map(planItem),
    ...c.tasks.map(taskItem),
    ...c.movements.map(movementItem),
  ];
}
