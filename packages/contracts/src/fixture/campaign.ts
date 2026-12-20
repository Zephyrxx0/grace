export const CAMPAIGN_ID = 'winter-demo';
export const CAMPAIGN_NAME = 'Winter Blanket Run';
export const BUNDLE_CAPACITY = 60;
export const INITIAL_REVISION = 1;

/** Sorted order is the plan order. */
export const SKUS = ['blanket', 'jacket'] as const;

export type NamedPlace = { id: string; name: string; order: number };

export const POINTS: readonly NamedPlace[] = [
  { id: 'point-north', name: 'North Depot', order: 1 },
  { id: 'point-south', name: 'South Depot', order: 2 },
];

export const SHELTERS: readonly NamedPlace[] = [
  { id: 'shelter-a', name: 'Oak Shelter', order: 1 },
  { id: 'shelter-b', name: 'Maple Shelter', order: 2 },
  { id: 'shelter-c', name: 'Pine Shelter', order: 3 },
];

/** One-way proxy distance in km: pointId -> shelterId -> km. */
export const DISTANCES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  'point-north': { 'shelter-a': 2, 'shelter-b': 5, 'shelter-c': 9 },
  'point-south': { 'shelter-a': 4, 'shelter-b': 3, 'shelter-c': 6 },
};
