import { loadConfig } from './config';
import { createDeps, type Deps } from './deps';
import type { HttpRequest, HttpResponse } from './http';
import { handleHttp } from './router';

type ApiGatewayV2Event = {
  rawPath?: string;
  requestContext?: { http?: { method?: string } };
  queryStringParameters?: Record<string, string | undefined> | null;
  headers?: Record<string, string | undefined> | null;
  body?: string | null;
  isBase64Encoded?: boolean;
};

// Built once per container: fail fast on bad config and reuse the DynamoDB client.
let deps: Deps | undefined;
const getDeps = (): Deps => (deps ??= createDeps(loadConfig()));

const lowercaseKeys = (h: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));

export function requestFromEvent(e: ApiGatewayV2Event): HttpRequest {
  const body = e.body ?? undefined;
  return {
    method: e.requestContext?.http?.method ?? 'GET',
    path: e.rawPath ?? '/',
    query: e.queryStringParameters ?? {},
    headers: lowercaseKeys(e.headers ?? {}),
    rawBody: body !== undefined && e.isBase64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body,
  };
}

export const handler = async (event: unknown): Promise<HttpResponse> =>
  handleHttp(requestFromEvent(event as ApiGatewayV2Event), getDeps());
