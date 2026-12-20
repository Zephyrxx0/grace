import {
  BUNDLE_CAPACITY, CAMPAIGN_ID, CAMPAIGN_NAME, DISTANCES, INITIAL_REVISION, NEEDS, POINTS, SHELTERS, STOCK,
} from '@grace/contracts';
import { campaignItems } from './repo/items';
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
    stocks: STOCK.map((s) => ({ ...s, updatedAt: now })),
    needs: NEEDS.map((n) => ({ ...n, updatedAt: now, createdAt: now })),
    plans: [],
    tasks: [],
    movements: [],
  };
}

export const buildSeedItems = (now: string) => campaignItems(buildSeedCampaign(now));
