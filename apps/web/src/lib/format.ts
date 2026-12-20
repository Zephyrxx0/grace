import type { MovementType, Role, StockBuckets, TaskState } from '@grace/contracts';

/** Percent from a permille value; floors like the server formula. `—` when there is nothing requested. */
export const formatPermille = (p: number | null): string => (p === null ? '—' : `${Math.floor(p / 10)}%`);

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** "just now", "12s ago", "3m ago", "2h ago"; `—` for an invalid date. Future times within skew read as "just now". */
export function formatRelativeTime(iso: string, now: number): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const seconds = Math.floor((now - t) / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

/** Localized full date and time, for tooltips. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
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

export const ROLE_LABEL: Record<Role, string> = {
  COORDINATOR: 'Coordinator',
  SHELTER: 'Shelter operator',
  VOLUNTEER: 'Volunteer',
};
