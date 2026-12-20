import { describe, expect, it } from 'vitest';
import { TOKEN_TTL_SECONDS, findPersona, issueToken, verifyToken } from '../src/auth/session';

const SECRET = 'test-secret-0123456789-abcdefghijklmnop';
const NOW = 1_700_000_000;
const rejected = expect.objectContaining({ code: 'UNAUTHENTICATED' });

const persona = findPersona('shelter-a-op')!;
const token = () => issueToken(persona, SECRET, NOW);

describe('findPersona', () => {
  it('returns the coordinator persona', () => {
    expect(findPersona('coordinator')).toEqual({
      personaId: 'coordinator',
      displayName: 'Maya (Coordinator)',
      role: 'COORDINATOR',
      shelterId: null,
    });
  });

  it('returns undefined for unknown ids', () => {
    expect(findPersona('nobody')).toBeUndefined();
  });
});

describe('verifyToken', () => {
  it('round-trips persona fields', () => {
    expect(verifyToken(token(), SECRET, NOW)).toEqual({
      sub: persona.personaId,
      role: persona.role,
      displayName: persona.displayName,
      shelterId: persona.shelterId,
      iat: NOW,
      exp: NOW + TOKEN_TTL_SECONDS,
    });
  });

  it('rejects a wrong secret', () => {
    expect(() => verifyToken(token(), 'x'.repeat(40), NOW)).toThrowError(rejected);
  });

  it('rejects a flipped signature character', () => {
    const t = token();
    const flipped = t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A');
    expect(() => verifyToken(flipped, SECRET, NOW)).toThrowError(rejected);
  });

  it('rejects a tampered payload with the old signature', () => {
    const [payloadPart, sig] = token().split('.') as [string, string];
    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...payload, role: 'COORDINATOR' })).toString('base64url');
    expect(() => verifyToken(`${forged}.${sig}`, SECRET, NOW)).toThrowError(rejected);
  });

  it('rejects at and after expiry but accepts one second before', () => {
    expect(() => verifyToken(token(), SECRET, NOW + TOKEN_TTL_SECONDS - 1)).not.toThrow();
    expect(() => verifyToken(token(), SECRET, NOW + TOKEN_TTL_SECONDS)).toThrowError(rejected);
    expect(() => verifyToken(token(), SECRET, NOW + TOKEN_TTL_SECONDS + 1)).toThrowError(rejected);
  });

  it.each(['garbage', 'nodothere', 'a.b.c', ''])('rejects malformed token %j', (bad) => {
    expect(() => verifyToken(bad, SECRET, NOW)).toThrowError(rejected);
  });

  it('rejects an iat far in the future', () => {
    const future = issueToken(persona, SECRET, NOW + 1000);
    expect(() => verifyToken(future, SECRET, NOW)).toThrowError(rejected);
  });
});
