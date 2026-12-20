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
