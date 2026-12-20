export type NeedView = {
  needId: string;
  shelterId: string;
  sku: string;
  requested: number;
  delivered: number;
  committed: number;
  actionable: number;
  urgent: boolean;
  overCommitted: boolean;
  version: number;
  updatedAt: string;
};
