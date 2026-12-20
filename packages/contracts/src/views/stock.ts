export type StockView = {
  sku: string;
  available: number;
  reserved: number;
  inTransit: number;
  delivered: number;
  lost: number;
  receivedTotal: number;
  version: number;
};

/** A stock row with its identity, returned by command responses. */
export type StockRowView = StockView & { pointId: string };
