import type { StockBuckets } from '@grace/contracts';
import { DomainError } from '../errors';
import type { NeedDelta, NeedRecord, StockDelta, StockRecord } from './types';

export const BUCKETS = ['available', 'reserved', 'inTransit', 'delivered', 'lost'] as const;

export function zeroDelta(partial: StockDelta = {}): StockBuckets {
  return {
    available: partial.available ?? 0,
    reserved: partial.reserved ?? 0,
    inTransit: partial.inTransit ?? 0,
    delivered: partial.delivered ?? 0,
    lost: partial.lost ?? 0,
  };
}

export function isZeroStockDelta(delta: StockDelta): boolean {
  return BUCKETS.every((b) => (delta[b] ?? 0) === 0);
}

export function applyStockDelta(stock: StockRecord, delta: StockDelta, now: string): StockRecord {
  const next: StockRecord = { ...stock, version: stock.version + 1, updatedAt: now };
  for (const b of BUCKETS) {
    next[b] = stock[b] + (delta[b] ?? 0);
    if (next[b] < 0) {
      throw new DomainError('INSUFFICIENT_STOCK', `Bucket ${b} would go negative`, { bucket: b });
    }
  }
  return next;
}

export function applyNeedDelta(need: NeedRecord, delta: NeedDelta, now: string): NeedRecord {
  const committed = need.committed + (delta.committed ?? 0);
  if (committed < 0) {
    throw new DomainError('INSUFFICIENT_STOCK', 'Need committed would go negative');
  }
  const delivered = need.delivered + (delta.delivered ?? 0);
  return { ...need, delivered, committed, version: need.version + 1, updatedAt: now };
}

export function assertConservation(stock: StockRecord): void {
  const sum = BUCKETS.reduce((acc, b) => acc + stock[b], 0);
  if (BUCKETS.some((b) => stock[b] < 0) || sum !== stock.receivedTotal) {
    throw new DomainError('INTERNAL_ERROR', 'Stock conservation violated', { sum });
  }
}
