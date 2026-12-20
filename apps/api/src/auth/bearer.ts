import { AppError } from '../errors';
import type { HttpRequest } from '../http';
import type { Actor } from '../repo';
import { verifyToken } from './session';

const BEARER = /^Bearer\s+(.+)$/i;

/** Derive the acting user from the Authorization header only; never from body or query. */
export function actorFromRequest(req: HttpRequest, secret: string, nowSec?: number): Actor {
  const header = req.headers.authorization ?? req.headers.Authorization;
  const token = header?.match(BEARER)?.[1];
  if (!token) throw new AppError('UNAUTHENTICATED', 'Sign in required');
  const p = verifyToken(token.trim(), secret, nowSec);
  return { sub: p.sub, role: p.role, displayName: p.displayName, shelterId: p.shelterId };
}
