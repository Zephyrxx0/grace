export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Tie-break used everywhere: (shelter.order, shelter.id) ascending. */
export const byShelter = (
  a: { order: number; shelterId: string },
  b: { order: number; shelterId: string },
): number => a.order - b.order || compareText(a.shelterId, b.shelterId);
