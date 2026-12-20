import { z } from 'zod';
import { resolveOutcomeSchema, shortText, versionNumber } from './primitives';

export const taskVersionRequest = z.object({ expectedVersion: versionNumber }).strict();

export const receiveTaskRequest = z
  .object({
    receivedQuantity: z.number().int().min(0),
    remainingExpected: z.boolean(),
    expectedVersion: versionNumber,
    requestId: z.string().uuid(),
    note: z.string().max(200).optional(),
  })
  .strict();

export const cancelTaskRequest = z
  .object({ expectedVersion: versionNumber, reason: shortText })
  .strict();

export const resolveTaskRequest = z
  .object({ outcome: resolveOutcomeSchema, expectedVersion: versionNumber })
  .strict();
