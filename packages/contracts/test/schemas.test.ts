import { describe, expect, it } from 'vitest';
import {
  approvePlanRequest,
  generatePlanRequest,
  patchNeedRequest,
  receiveStockRequest,
  receiveTaskRequest,
} from '../src';

const uuid = '123e4567-e89b-42d3-a456-426614174000';

describe('request schemas', () => {
  it('rejects unknown fields', () => {
    expect(generatePlanRequest.safeParse({ sku: 'blanket', extra: 1 }).success).toBe(false);
    expect(approvePlanRequest.safeParse({ expectedRevision: 1, role: 'COORDINATOR' }).success).toBe(false);
  });

  it('accepts an empty generate-plan body', () => {
    expect(generatePlanRequest.safeParse({}).success).toBe(true);
  });

  it('requires at least one field when patching a need', () => {
    expect(patchNeedRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(patchNeedRequest.safeParse({ expectedVersion: 1, urgent: false }).success).toBe(true);
  });

  it('enforces quantity bounds and uuid request ids', () => {
    const base = { pointId: 'point-north', sku: 'blanket', requestId: uuid };
    expect(receiveStockRequest.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(receiveStockRequest.safeParse({ ...base, quantity: 10001 }).success).toBe(false);
    expect(receiveStockRequest.safeParse({ ...base, quantity: 10000 }).success).toBe(true);
    expect(receiveStockRequest.safeParse({ ...base, quantity: 1, requestId: 'nope' }).success).toBe(false);
  });

  it('allows a zero-unit receipt but not a negative one', () => {
    const body = { remainingExpected: true, expectedVersion: 2, requestId: uuid };
    expect(receiveTaskRequest.safeParse({ ...body, receivedQuantity: 0 }).success).toBe(true);
    expect(receiveTaskRequest.safeParse({ ...body, receivedQuantity: -1 }).success).toBe(false);
  });
});
