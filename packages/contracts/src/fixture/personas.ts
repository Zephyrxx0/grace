import type { Role } from '../enums';

export type Persona = {
  personaId: string;
  displayName: string;
  role: Role;
  shelterId: string | null;
};

export const PERSONAS: readonly Persona[] = [
  { personaId: 'coordinator', displayName: 'Maya (Coordinator)', role: 'COORDINATOR', shelterId: null },
  { personaId: 'shelter-a-op', displayName: 'Oak Shelter Operator', role: 'SHELTER', shelterId: 'shelter-a' },
  { personaId: 'shelter-b-op', displayName: 'Maple Shelter Operator', role: 'SHELTER', shelterId: 'shelter-b' },
  { personaId: 'shelter-c-op', displayName: 'Pine Shelter Operator', role: 'SHELTER', shelterId: 'shelter-c' },
  { personaId: 'vol-1', displayName: 'Ravi (Volunteer)', role: 'VOLUNTEER', shelterId: null },
  { personaId: 'vol-2', displayName: 'Sam (Volunteer)', role: 'VOLUNTEER', shelterId: null },
];
