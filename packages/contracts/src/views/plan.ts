import type { EffectivePlanStatus, PlanStatus, ReasonCode } from '../enums';

export type Transfer = { pointId: string; shelterId: string; sku: string; quantity: number };

export type Bundle = Transfer & { index: number };

export type PerShelterRow = {
  shelterId: string;
  sku: string;
  requested: number;
  delivered: number;
  committed: number;
  actionable: number;
  proposed: number;
  remainingUnmet: number;
  reasonCodes: ReasonCode[];
  explanation: string;
};

export type SkuMetrics = {
  sku: string;
  requested: number;
  delivered: number;
  committed: number;
  actionable: number;
  available: number;
  proposed: number;
  remainingUnmet: number;
  minCoveragePermille: number | null;
  proposedMinCoveragePermille: number | null;
  bundles: number;
  estimatedKm: number;
};

export type AllocationProposal = {
  policy: 'URGENT_THEN_FAIR';
  skus: string[];
  transfers: Transfer[];
  bundles: Bundle[];
  perShelter: PerShelterRow[];
  metricsBySku: SkuMetrics[];
  warnings: string[];
};

export type PlanView = AllocationProposal & {
  planId: string;
  status: PlanStatus;
  effectiveStatus: EffectivePlanStatus;
  inputRevision: number;
  scope: { sku?: string };
  createdAt: string;
  createdBy: string;
  approvedAt?: string;
  approvedBy?: string;
  version: number;
};
