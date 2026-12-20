import type { Deps } from '../deps';
import type { HttpRequest, HttpResponse } from '../http';
import type { Actor } from '../repo';

export type RouteContext = {
  req: HttpRequest;
  params: Record<string, string>;
  query: Record<string, string | undefined>;
  actor?: Actor;
  deps: Deps;
};

export type RouteHandler = (ctx: RouteContext) => Promise<HttpResponse>;

export type Route = {
  method: string;
  segments: string[];
  handler: RouteHandler;
  public: boolean;
};

export function route(method: string, pattern: string, handler: RouteHandler, isPublic = false): Route {
  return { method, segments: pattern.split('/').filter(Boolean), handler, public: isPublic };
}

/** Authenticated handlers always receive an actor; this narrows the optional type. */
export function requireActor(ctx: RouteContext): Actor {
  if (!ctx.actor) throw new Error('Route requires authentication');
  return ctx.actor;
}
