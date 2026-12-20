import type { MovementType, StockBuckets, TaskState } from '@grace/contracts';

/** Percent from a permille value; floors like the server formula. `—` when there is nothing requested. */
export const formatPermille = (p: number | null): string => (p === null ? '—' : `${Math.floor(p / 10)}%`);

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const SKU_LABEL: Record<string, string> = { blanket: 'Blankets', jacket: 'Jackets' };
export const SKU_SINGULAR: Record<string, string> = { blanket: 'blanket', jacket: 'jacket' };
export const skuLabel = (sku: string) => SKU_LABEL[sku] ?? sku;

export const SHELTER_LABEL: Record<string, string> = {
  'shelter-a': 'Oak Shelter',
  'shelter-b': 'Maple Shelter',
  'shelter-c': 'Pine Shelter',
};

export const TASK_STATE_LABEL: Record<TaskState, string> = {
  OPEN: 'Open',
  CLAIMED: 'Claimed',
  PICKED_UP: 'Picked up',
  PARTIALLY_RECEIVED: 'Partially received',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  RECEIVE_STOCK: 'Received stock',
  PLAN_APPROVED: 'Plan approved',
  PICKUP: 'Picked up',
  RECEIPT: 'Shelter receipt',
  CANCEL: 'Cancelled',
  RESOLVE_RETURNED: 'Resolved: returned',
  RESOLVE_LOST: 'Resolved: lost',
  RESOLVE_DELIVERED: 'Resolved: delivered',
};

const BUCKET_LABEL: Record<keyof StockBuckets, string> = {
  available: 'available',
  reserved: 'reserved',
  inTransit: 'in transit',
  delivered: 'delivered',
  lost: 'lost',
};

/** e.g. "reserved −40 · available +40"; empty when nothing moved. */
export function formatDeltas(deltas: StockBuckets): string {
  return (Object.keys(BUCKET_LABEL) as (keyof StockBuckets)[])
    .filter((k) => deltas[k] !== 0)
    .map((k) => `${BUCKET_LABEL[k]} ${deltas[k] > 0 ? '+' : '−'}${Math.abs(deltas[k])}`)
    .join(' · ');
}
