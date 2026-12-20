import { z } from 'zod';
import { quantity, versionNumber } from './primitives';

export const sessionRequest = z.object({ personaId: z.string().min(1) }).strict();

export const receiveStockRequest = z
  .object({
    pointId: z.string().min(1),
    sku: z.string().min(1),
    quantity: quantity(1),
    requestId: z.string().uuid(),
    reason: z.string().max(200).optional(),
  })
  .strict();

export const createNeedRequest = z
  .object({
    shelterId: z.string().min(1).optional(),
    sku: z.string().min(1),
    requested: quantity(0),
    urgent: z.boolean().optional(),
  })
  .strict();

export const patchNeedRequest = z
  .object({
    requested: quantity(0).optional(),
    urgent: z.boolean().optional(),
    expectedVersion: versionNumber,
  })
  .strict()
  .refine((v) => v.requested !== undefined || v.urgent !== undefined, {
    message: 'At least one field is required',
  });

export const generatePlanRequest = z.object({ sku: z.string().min(1).optional() }).strict();

export const approvePlanRequest = z.object({ expectedRevision: versionNumber }).strict();
