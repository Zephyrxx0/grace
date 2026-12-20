import type { AppConfig } from '../../apps/api/src/config';
import type { Deps } from '../../apps/api/src/deps';
import type { HttpResponse } from '../../apps/api/src/http';
import { handleHttp } from '../../apps/api/src/router';
import { repo } from './helpers';

export const SECRET = 'integration-test-secret-0123456789abcdef';
export const NOW = '2025-01-01T10:00:00.000Z';

export function makeDeps(overrides: Partial<AppConfig> = {}): Deps {
  const config: AppConfig = {
    appEnv: 'local', demoMode: true, tableName: 'grace-test', sessionSecret: SECRET,
    allowedOrigin: 'http://localhost:3000', dynamodbEndpoint: undefined, port: 4000, ...overrides,
  };
  return { repo, config, now: () => NOW };
}

type Options = { token?: string; body?: unknown; rawBody?: string; query?: Record<string, string>; deps?: Deps };

/** Call the full request pipeline without a network hop. */
export function call(method: string, path: string, opts: Options = {}): Promise<HttpResponse> {
  const rawBody = opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  return handleHttp(
    {
      method, path, query: opts.query ?? {}, rawBody,
      headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
    },
    opts.deps ?? makeDeps(),
    () => {},
  );
}

export const bodyOf = (res: HttpResponse) => JSON.parse(res.body ?? 'null');

export async function tokenFor(personaId: string): Promise<string> {
  const res = await call('POST', '/v1/session', { body: { personaId } });
  return bodyOf(res).data.token;
}
