import type { MovementView, PlanView, Role } from '@grace/contracts';
import type { NeedRecord, StockRecord, TaskRecord } from '@grace/domain';

export type Actor = { sub: string; role: Role; displayName: string; shelterId: string | null };

export type MetaRow = {
  campaignId: string;
  name: string;
  state: 'ACTIVE';
  revision: number;
  bundleCapacity: number;
  distances: Record<string, Record<string, number>>;
  updatedAt: string;
};
export type PointRow = { pointId: string; name: string; order: number };
export type ShelterRow = { shelterId: string; name: string; order: number };
export type StockRow = StockRecord & { pointId: string; sku: string };
export type NeedRow = NeedRecord & { needId: string; shelterId: string; sku: string; createdAt: string };
export type PlanRow = Omit<PlanView, 'effectiveStatus'>;
export type TaskRow = TaskRecord;
export type MovementRow = Omit<MovementView, 'pointName' | 'shelterName' | 'actorName'>;

/** Snapshot of the whole campaign partition. */
export type Campaign = {
  meta: MetaRow;
  points: PointRow[];
  shelters: ShelterRow[];
  stocks: StockRow[];
  needs: NeedRow[];
  plans: PlanRow[];
  tasks: TaskRow[];
  movements: MovementRow[];
};

export type Keyed = { PK: string; SK: string };
export type Item = Keyed & Record<string, unknown>;

/** Dependencies shared by every repository operation. */
export type RepoContext = {
  doc: import('@aws-sdk/lib-dynamodb').DynamoDBDocumentClient;
  table: string;
  now: () => string;
  newId: () => string;
};
