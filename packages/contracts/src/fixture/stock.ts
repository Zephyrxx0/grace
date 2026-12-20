export type StockBuckets = {
  available: number;
  reserved: number;
  inTransit: number;
  delivered: number;
  lost: number;
};

export type FixtureStock = StockBuckets & {
  pointId: string;
  sku: string;
  receivedTotal: number;
  version: number;
};

function row(pointId: string, sku: string, available: number): FixtureStock {
  return {
    pointId,
    sku,
    available,
    reserved: 0,
    inTransit: 0,
    delivered: 0,
    lost: 0,
    receivedTotal: available,
    version: 1,
  };
}

export const STOCK: readonly FixtureStock[] = [
  row('point-north', 'blanket', 80),
  row('point-south', 'blanket', 40),
  row('point-north', 'jacket', 18),
  row('point-south', 'jacket', 12),
];
