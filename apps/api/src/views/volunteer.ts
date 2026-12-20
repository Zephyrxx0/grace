import type { Persona, VolunteerTasksResponse, VolunteerTaskView } from '@grace/contracts';
import type { Campaign } from '../repo/types';
import { buildLookup } from './lookup';
import { toTaskView } from './mappers';

export function buildVolunteerTasks(
  c: Campaign,
  personas: readonly Persona[],
  personaId: string,
): VolunteerTasksResponse {
  const names = buildLookup(c, personas);
  const view = (t: Campaign['tasks'][number]): VolunteerTaskView => ({
    ...toTaskView(t, names),
    distanceKm: c.meta.distances[t.pointId]?.[t.shelterId] ?? null,
  });
  return {
    open: c.tasks.filter((t) => t.state === 'OPEN').sort((a, b) => (a.taskId < b.taskId ? -1 : 1)).map(view),
    mine: c.tasks
      .filter((t) => t.claimedBy === personaId)
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
      .map(view),
  };
}
