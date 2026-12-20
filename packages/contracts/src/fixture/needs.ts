export type FixtureNeed = {
  needId: string;
  shelterId: string;
  sku: string;
  requested: number;
  delivered: number;
  committed: number;
  urgent: boolean;
  version: number;
};

export const needIdOf = (shelterId: string, sku: string) => `${shelterId}__${sku}`;

function need(shelterId: string, sku: string, requested: number): FixtureNeed {
  return {
    needId: needIdOf(shelterId, sku),
    shelterId,
    sku,
    requested,
    delivered: 0,
    committed: 0,
    urgent: false,
    version: 1,
  };
}

export const NEEDS: readonly FixtureNeed[] = [
  need('shelter-a', 'blanket', 100),
  need('shelter-b', 'blanket', 100),
  need('shelter-c', 'blanket', 100),
  need('shelter-a', 'jacket', 20),
  need('shelter-b', 'jacket', 15),
];
