import { actorFromRequest } from './auth/bearer';
import type { Deps } from './deps';
import { AppError } from './errors';
import { errorResponse, type HttpRequest, type HttpResponse, type LogFn } from './http';
import { corsHeaders } from './local/cors';
import { normalizePath } from './parse';
import { ROUTES } from './routes';
import type { Route } from './routes/types';

type Match = { route: Route; params: Record<string, string> };

export function matchRoute(method: string, path: string, routes: Route[] = ROUTES): Match | null {
  const parts = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = r.segments.every((seg, i) => {
      const part = parts[i] as string;
      if (!seg.startsWith(':')) return seg === part;
      params[seg.slice(1)] = decodeURIComponent(part);
      return true;
    });
    if (matches) return { route: r, params };
  }
  return null;
}

const defaultLog: LogFn = (entry) => console.error(JSON.stringify(entry));

/** The whole request pipeline: normalize, route, authenticate, handle, map errors. */
export async function handleHttp(req: HttpRequest, deps: Deps, log: LogFn = defaultLog): Promise<HttpResponse> {
  try {
    if (req.method.toUpperCase() === 'OPTIONS') {
      const headers = corsHeaders(req.headers.origin, deps.config.allowedOrigin);
      return {
        statusCode: req.headers.origin === deps.config.allowedOrigin ? 204 : 403,
        headers,
      };
    }
    const path = normalizePath(req.path);
    const match = matchRoute(req.method.toUpperCase(), path);
    if (!match) throw new AppError('NOT_FOUND', 'Not found');
    const actor = match.route.public ? undefined : actorFromRequest(req, deps.config.sessionSecret, deps.nowSec?.());
    return await match.route.handler({ req: { ...req, path }, params: match.params, query: req.query, actor, deps });
  } catch (err) {
    return errorResponse(err, log);
  }
}
