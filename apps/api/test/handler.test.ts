import { describe, expect, it } from 'vitest';
import { requestFromEvent } from '../src/handler';
import { errorResponse, STATUS_BY_CODE } from '../src/http';
import { AppError } from '../src/errors';
import { matchRoute } from '../src/router';
import { normalizePath } from '../src/parse';

describe('http core', () => {
  it('maps every error code to its documented status', () => {
    expect(STATUS_BY_CODE).toMatchObject({
      INVALID_INPUT: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, STALE_PLAN: 409,
      TASK_ALREADY_CLAIMED: 409, INVALID_TRANSITION: 409, VERSION_CONFLICT: 409, INSUFFICIENT_STOCK: 409,
      DUPLICATE_REQUEST: 409, OVER_COMMITTED: 409, PLAN_TOO_LARGE: 422, EMPTY_PLAN: 422, INTERNAL_ERROR: 500,
    });
  });

  it('renders app errors with details and hides internals of unknown errors', () => {
    const known = errorResponse(new AppError('STALE_PLAN', 'stale', { currentRevision: 3 }), () => {});
    expect(known.statusCode).toBe(409);
    expect(JSON.parse(known.body!)).toEqual({ error: { code: 'STALE_PLAN', message: 'stale', details: { currentRevision: 3 } } });
    const logged: unknown[] = [];
    const unknown = errorResponse(new Error('db password is hunter2'), (e) => logged.push(e));
    expect(JSON.parse(unknown.body!)).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected error' } });
    expect(logged).toHaveLength(1);
  });

  it('normalizes paths', () => {
    expect(normalizePath('/v1/board/')).toBe('/v1/board');
    expect(normalizePath('//v1///board?x=1')).toBe('/v1/board');
    expect(normalizePath('/')).toBe('/');
  });

  it('matches routes by method and path only', () => {
    expect(matchRoute('GET', '/v1/health')?.route.public).toBe(true);
    expect(matchRoute('POST', '/v1/health')).toBeNull();
    expect(matchRoute('GET', '/v1/nope')).toBeNull();
  });

  it('builds requests from API Gateway v2 events', () => {
    const req = requestFromEvent({
      rawPath: '/v1/session', requestContext: { http: { method: 'POST' } },
      headers: { Authorization: 'Bearer x' }, body: Buffer.from('{"a":1}').toString('base64'), isBase64Encoded: true,
    });
    expect(req).toMatchObject({ method: 'POST', path: '/v1/session', headers: { authorization: 'Bearer x' }, rawBody: '{"a":1}' });
  });
});
