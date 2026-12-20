import type { Persona, ShelterResponse } from '@grace/contracts';
import { AppError } from '../errors';
import type { Campaign } from '../repo/types';
import { latestPlans } from './board';
import { buildLookup } from './lookup';
import { toNeedView, toTaskView } from './mappers';

export function buildShelter(c: Campaign, personas: readonly Persona[], shelterId: string): ShelterResponse {
  const shelter = c.shelters.find((s) => s.shelterId === shelterId);
  if (!shelter) throw new AppError('NOT_FOUND', 'Shelter not found');
  const names = buildLookup(c, personas);
  const { latestDraft, latestApproved } = latestPlans(c);
  const plan = latestDraft ?? latestApproved;
  return {
    shelter: { shelterId, name: shelter.name },
    needs: c.needs.filter((n) => n.shelterId === shelterId).map(toNeedView),
    tasks: c.tasks.filter((t) => t.shelterId === shelterId).map((t) => toTaskView(t, names)),
    explanation: plan
      ? {
          planId: plan.planId,
          effectiveStatus: plan.effectiveStatus,
          inputRevision: plan.inputRevision,
          stale: plan.inputRevision !== c.meta.revision,
          rows: plan.perShelter.filter((r) => r.shelterId === shelterId),
        }
      : null,
    revision: c.meta.revision,
  };
}
