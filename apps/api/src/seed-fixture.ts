import {
  BUNDLE_CAPACITY, CAMPAIGN_ID, CAMPAIGN_NAME, DISTANCES, INITIAL_REVISION, NEEDS, POINTS, SHELTERS, STOCK,
} from '@grace/contracts';
import { campaignItems } from './repo/items';
import { NEED_MINUTES_AGO, minutesBefore, openingMovements, stockArrivedAt } from './seed-opening';
import type { Campaign } from './repo/types';

/** The seeded demo campaign as a typed snapshot. */
export function buildSeedCampaign(now: string): Campaign {
  return {
    meta: {
      campaignId: CAMPAIGN_ID, name: CAMPAIGN_NAME, state: 'ACTIVE', revision: INITIAL_REVISION,
      bundleCapacity: BUNDLE_CAPACITY, distances: structuredClone(DISTANCES) as Campaign['meta']['distances'],
      updatedAt: now,
    },
    points: POINTS.map((p) => ({ pointId: p.id, name: p.name, order: p.order })),
    shelters: SHELTERS.map((s) => ({ shelterId: s.id, name: s.name, order: s.order })),
    stocks: STOCK.map((s, i) => ({ ...s, updatedAt: stockArrivedAt(now, i) })),
    needs: NEEDS.map((n, i) => {
      const recordedAt = minutesBefore(now, NEED_MINUTES_AGO[i] ?? 0);
      return { ...n, createdAt: recordedAt, updatedAt: recordedAt };
    }),
    plans: [],
    tasks: [],
    movements: openingMovements(now),
  };
}

export const buildSeedItems = (now: string) => campaignItems(buildSeedCampaign(now));
