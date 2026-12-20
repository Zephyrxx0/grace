import type { z } from 'zod';
import type { createNeedRequest, generatePlanRequest, patchNeedRequest, receiveStockRequest } from './stock-need';
import type { approvePlanRequest } from './stock-need';
import type { cancelTaskRequest, receiveTaskRequest, resolveTaskRequest, taskVersionRequest } from './task';

export type ReceiveStockInput = z.infer<typeof receiveStockRequest>;
export type CreateNeedInput = z.infer<typeof createNeedRequest>;
export type PatchNeedInput = z.infer<typeof patchNeedRequest>;
export type GeneratePlanInput = z.infer<typeof generatePlanRequest>;
export type ApprovePlanInput = z.infer<typeof approvePlanRequest>;
export type TaskVersionInput = z.infer<typeof taskVersionRequest>;
export type ReceiveTaskInput = z.infer<typeof receiveTaskRequest>;
export type CancelTaskInput = z.infer<typeof cancelTaskRequest>;
export type ResolveTaskInput = z.infer<typeof resolveTaskRequest>;
