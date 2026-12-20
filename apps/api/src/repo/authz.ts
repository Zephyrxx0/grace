import type { Role } from '@grace/contracts';
import type { ActorRef } from '@grace/domain';
import { AppError } from '../errors';
import type { Actor } from './types';

export function requireRole(actor: Actor, ...roles: Role[]): void {
  if (!roles.includes(actor.role)) throw new AppError('FORBIDDEN', 'Your role cannot perform this action');
}

export const toActorRef = (actor: Actor): ActorRef => ({ sub: actor.sub, role: actor.role });

export function requireOwnShelter(actor: Actor, shelterId: string): void {
  if (actor.role === 'SHELTER' && actor.shelterId !== shelterId) {
    throw new AppError('FORBIDDEN', 'You can only act on your own shelter');
  }
}
