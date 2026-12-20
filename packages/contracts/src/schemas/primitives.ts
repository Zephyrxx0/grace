import { z } from 'zod';
import { RESOLVE_OUTCOMES, ROLES, TASK_STATES, PLAN_STATUSES, MOVEMENT_TYPES } from '../enums';

export const roleSchema = z.enum(ROLES);
export const taskStateSchema = z.enum(TASK_STATES);
export const planStatusSchema = z.enum(PLAN_STATUSES);
export const movementTypeSchema = z.enum(MOVEMENT_TYPES);
export const resolveOutcomeSchema = z.enum(RESOLVE_OUTCOMES);

export const quantity = (min: number, max = 10000) => z.number().int().min(min).max(max);
export const versionNumber = z.number().int().min(1);
export const shortText = z.string().min(1).max(200);
