import type { MovementView, Persona } from '@grace/contracts';
import type { Campaign } from '../repo/types';
import { recentActivity } from './board';

export const buildActivity = (c: Campaign, personas: readonly Persona[], limit: number): MovementView[] =>
  recentActivity(c, personas, limit);
