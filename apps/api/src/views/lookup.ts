import { PERSONAS, POINTS, SHELTERS, type Persona } from '@grace/contracts';
import type { Campaign } from '../repo/types';

export type Lookup = {
  pointName: (id: string) => string;
  shelterName: (id: string) => string;
  personaName: (id: string) => string | null;
};

export function buildLookup(c: Campaign, personas: readonly Persona[]): Lookup {
  const points = new Map(c.points.map((p) => [p.pointId, p.name]));
  const shelters = new Map(c.shelters.map((s) => [s.shelterId, s.name]));
  const people = new Map(personas.map((p) => [p.personaId, p.displayName]));
  return {
    pointName: (id) => points.get(id) ?? id,
    shelterName: (id) => shelters.get(id) ?? id,
    personaName: (id) => people.get(id) ?? null,
  };
}

/** Name lookup from static fixture data, for command responses that have no snapshot. */
export function fixtureLookup(): Lookup {
  const points = new Map(POINTS.map((p) => [p.id, p.name]));
  const shelters = new Map(SHELTERS.map((s) => [s.id, s.name]));
  const people = new Map(PERSONAS.map((p) => [p.personaId, p.displayName]));
  return {
    pointName: (id) => points.get(id) ?? id,
    shelterName: (id) => shelters.get(id) ?? id,
    personaName: (id) => people.get(id) ?? null,
  };
}
