import type { MovementView } from './movement';
import type { NeedView } from './need';
import type { PerShelterRow, PlanView } from './plan';
import type { StockView } from './stock';
import type { TaskView, VolunteerTaskView } from './task';
import type { EffectivePlanStatus } from '../enums';

export type SkuSummary = {
  sku: string;
  available: number;
  reserved: number;
  inTransit: number;
  delivered: number;
  lost: number;
  requested: number;
  committed: number;
  actionable: number;
  urgentActionable: number;
  minCoveragePermille: number | null;
};

export type BoardResponse = {
  campaign: {
    id: string;
    name: string;
    state: string;
    revision: number;
    bundleCapacity: number;
    asOf: string;
  };
  points: { pointId: string; name: string; order: number; stock: StockView[] }[];
  shelters: { shelterId: string; name: string; order: number; needs: NeedView[] }[];
  summaryBySku: SkuSummary[];
  plans: { latestDraft: PlanView | null; latestApproved: PlanView | null };
  tasks: TaskView[];
  activity: MovementView[];
};

export type ShelterResponse = {
  shelter: { shelterId: string; name: string };
  needs: NeedView[];
  tasks: TaskView[];
  explanation: {
    planId: string;
    effectiveStatus: EffectivePlanStatus;
    inputRevision: number;
    stale: boolean;
    rows: PerShelterRow[];
  } | null;
  revision: number;
};

export type VolunteerTasksResponse = {
  open: VolunteerTaskView[];
  mine: VolunteerTaskView[];
};

export type ActivityResponse = { movements: MovementView[] };
