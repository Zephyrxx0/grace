import { PERSONAS, sessionRequest, type Persona } from '@grace/contracts';
import { issueToken, findPersona } from '../auth/session';
import { AppError } from '../errors';
import { json, noContent } from '../http';
import { parseBody } from '../parse';
import { route, type RouteContext } from './types';

const publicPersona = ({ personaId, displayName, role, shelterId }: Persona) => ({
  personaId, displayName, role, shelterId,
});

function requireDemoMode(ctx: RouteContext): void {
  if (!ctx.deps.config.demoMode) throw new AppError('NOT_FOUND', 'Not found');
}

export const sessionRoutes = [
  route('GET', '/v1/health', async (ctx) => json(200, { data: { status: 'ok', demoMode: ctx.deps.config.demoMode } }), true),
  route('GET', '/v1/session/personas', async (ctx) => {
    requireDemoMode(ctx);
    return json(200, { data: PERSONAS.map(publicPersona) });
  }, true),
  route('POST', '/v1/session', async (ctx) => {
    requireDemoMode(ctx);
    const { personaId } = parseBody(ctx.req.rawBody, sessionRequest);
    const persona = findPersona(personaId);
    if (!persona) throw new AppError('INVALID_INPUT', 'Unknown persona');
    const token = issueToken(persona, ctx.deps.config.sessionSecret, ctx.deps.nowSec?.());
    return json(200, { data: { token, persona: publicPersona(persona) } });
  }, true),
  route('POST', '/v1/session/logout', async () => noContent(), true),
];
