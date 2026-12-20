import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Persona, Role } from '@grace/contracts';
import { PERSONAS, ROLES } from '@grace/contracts';
import { AppError } from '../errors';

export const TOKEN_TTL_SECONDS = 8 * 3600;
const MAX_CLOCK_SKEW_SECONDS = 60;

export type TokenPayload = {
  sub: string;
  role: Role;
  displayName: string;
  shelterId: string | null;
  iat: number;
  exp: number;
};

export function findPersona(personaId: string): Persona | undefined {
  return PERSONAS.find((p) => p.personaId === personaId);
}

function sign(payloadPart: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadPart).digest('base64url');
}

export function issueToken(
  persona: Persona,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): string {
  const payload: TokenPayload = {
    sub: persona.personaId,
    role: persona.role,
    displayName: persona.displayName,
    shelterId: persona.shelterId,
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS,
  };
  const payloadPart = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${payloadPart}.${sign(payloadPart, secret)}`;
}

function unauthenticated(): AppError {
  return new AppError('UNAUTHENTICATED', 'Sign in required');
}

function isPayload(value: unknown): value is TokenPayload {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.sub === 'string' &&
    typeof p.role === 'string' &&
    (ROLES as readonly string[]).includes(p.role) &&
    typeof p.displayName === 'string' &&
    (p.shelterId === null || typeof p.shelterId === 'string') &&
    Number.isInteger(p.iat) &&
    Number.isInteger(p.exp)
  );
}

function signatureMatches(payloadPart: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(sign(payloadPart, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function parsePayload(payloadPart: string): unknown {
  try {
    return JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch {
    throw unauthenticated();
  }
}

export function verifyToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): TokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2) throw unauthenticated();
  const [payloadPart, signature] = parts as [string, string];
  if (!signatureMatches(payloadPart, signature, secret)) throw unauthenticated();
  const payload = parsePayload(payloadPart);
  if (!isPayload(payload)) throw unauthenticated();
  if (payload.exp <= nowSec || payload.iat > nowSec + MAX_CLOCK_SKEW_SECONDS) {
    throw unauthenticated();
  }
  return payload;
}
