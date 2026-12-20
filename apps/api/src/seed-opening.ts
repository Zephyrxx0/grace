import { STOCK, type FixtureStock } from '@grace/contracts';
import { zeroDelta } from '@grace/domain';
import type { MovementRow } from './repo/types';

/** Minutes before the seed time at which each opening batch arrived, in STOCK order. */
const STOCK_MINUTES_AGO = [36, 27, 15, 6] as const;
/** Minutes before the seed time at which each fixture need was recorded, in NEEDS order. */
export const NEED_MINUTES_AGO = [30, 24, 21, 18, 12] as const;

export const OPENING_ACTOR = 'coordinator';
export const OPENING_NOTE = 'Opening stock from the winter collection drive (synthetic demo).';

/** An ISO timestamp `minutes` before `now`. Pure: the only clock input is the seed time. */
export function minutesBefore(now: string, minutes: number): string {
  return new Date(new Date(now).getTime() - minutes * 60_000).toISOString();
}

export const openingMovementId = (pointId: string, sku: string) => `opening-stock-${pointId}-${sku}`;

/** When each stock row's opening batch arrived. */
export function stockArrivedAt(now: string, index: number): string {
  return minutesBefore(now, STOCK_MINUTES_AGO[index] ?? 0);
}

function toMovement(row: FixtureStock, occurredAt: string): MovementRow {
  return {
    movementId: openingMovementId(row.pointId, row.sku),
    type: 'RECEIVE_STOCK',
    pointId: row.pointId,
    sku: row.sku,
    quantity: row.receivedTotal,
    bucketDeltas: zeroDelta({ available: row.receivedTotal }),
    actorId: OPENING_ACTOR,
    actorRole: 'COORDINATOR',
    occurredAt,
    note: OPENING_NOTE,
  };
}

/**
 * Ledger-only explanations of the opening stock. They describe the fixture rows and are never applied
 * through the receive command, so stock, needs and the revision are unchanged.
 */
export function openingMovements(now: string): MovementRow[] {
  return STOCK.map((row, i) => toMovement(row, stockArrivedAt(now, i)));
}
