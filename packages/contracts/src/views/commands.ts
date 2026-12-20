import type { MovementView } from './movement';
import type { NeedView } from './need';
import type { PlanView } from './plan';
import type { StockRowView } from './stock';
import type { TaskView } from './task';

export type ApiMeta = { asOf: string; revision: number };

export type PublicPersona = {
  personaId: string;
  displayName: string;
  role: 'COORDINATOR' | 'SHELTER' | 'VOLUNTEER';
  shelterId: string | null;
};

export type SignInResponse = { token: string; persona: PublicPersona };

export type ReceiveStockResponse = { stock: StockRowView; movement: MovementView; revision: number };

export type NeedImpact = {
  previousActionable: number;
  newActionable: number;
  lockedCommitted: number;
  note: string;
};

export type NeedCommandResponse = {
  need: NeedView;
  actionable: number;
  overCommitted: boolean;
  revision: number;
  impact?: NeedImpact;
};

export type ApprovePlanResponse = {
  plan: PlanView;
  taskIds: string[];
  tasks: TaskView[];
  revision: number;
  summary: { tasksCreated: number; stockUpdates: number; needUpdates: number };
};

export type TaskCommandResponse = {
  task: TaskView;
  stock?: StockRowView;
  need?: NeedView;
  revision: number;
};
