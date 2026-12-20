export type AllocationInput = {
  skuFilter?: string;
  bundleCapacity: number;
  points: { id: string; order: number }[];
  shelters: { id: string; order: number }[];
  /** pointId -> shelterId -> km */
  distances: Record<string, Record<string, number>>;
  stocks: { pointId: string; sku: string; available: number }[];
  needs: NeedInput[];
};

export type NeedInput = {
  shelterId: string;
  sku: string;
  requested: number;
  delivered: number;
  committed: number;
  urgent: boolean;
};

/** A need with its shelter ordering resolved. */
export type OrderedNeed = NeedInput & { order: number; actionable: number };

export const MAX_BUNDLES = 20;
