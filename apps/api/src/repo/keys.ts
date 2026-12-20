import { CAMPAIGN_ID } from '@grace/contracts';

export const pk = () => `CAMPAIGN#${CAMPAIGN_ID}`;

export const sk = {
  meta: 'META',
  point: (id: string) => `POINT#${id}`,
  stock: (pointId: string, sku: string) => `STOCK#${pointId}#${sku}`,
  shelter: (id: string) => `SHELTER#${id}`,
  need: (shelterId: string, sku: string) => `NEED#${shelterId}#${sku}`,
  plan: (id: string) => `PLAN#${id}`,
  task: (id: string) => `TASK#${id}`,
  movement: (id: string) => `MOVE#${id}`,
};

export const movementId = {
  stock: (requestId: string) => `move-stock-${requestId}`,
  approve: (taskId: string) => `move-${taskId}-approve`,
  pickup: (taskId: string) => `move-${taskId}-pickup`,
  cancel: (taskId: string) => `move-${taskId}-cancel`,
  receive: (requestId: string) => `move-receive-${requestId}`,
  resolve: (taskId: string, outcome: string) => `move-${taskId}-resolve-${outcome.toLowerCase()}`,
};

export const taskIdFor = (planId: string, index: number) =>
  `task-${planId}-${String(index).padStart(2, '0')}`;

/** needId is `<shelterId>__<sku>`. */
export function parseNeedId(needId: string): { shelterId: string; sku: string } | null {
  const [shelterId, sku, ...rest] = needId.split('__');
  return shelterId && sku && rest.length === 0 ? { shelterId, sku } : null;
}
