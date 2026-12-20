import { randomUUID } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { loadConfig } from './config';
import { createDeps } from './deps';
import { errorResponse, type HttpResponse } from './http';
import { corsHeaders } from './local/cors';
import { toHttpRequest } from './local/request';
import { handleHttp } from './router';

const config = loadConfig();
const deps = createDeps(config);
const logError = (entry: Record<string, unknown>) => console.error(JSON.stringify(entry));

function send(res: ServerResponse, out: HttpResponse, extra: Record<string, string>): void {
  res.writeHead(out.statusCode, { ...out.headers, ...extra });
  res.end(out.body);
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  const requestId = randomUUID();
  const cors = corsHeaders(req.headers.origin, config.allowedOrigin);
  let out: HttpResponse;
  if (req.method === 'OPTIONS') {
    out = { statusCode: 204, headers: {} };
  } else {
    try {
      out = await handleHttp(await toHttpRequest(req), deps);
    } catch (err) {
      out = errorResponse(err, logError);
    }
  }
  send(res, out, cors);
  // One line per request: never headers, tokens or bodies.
  console.log(JSON.stringify({ requestId, method: req.method, path: req.url?.split('?')[0], status: out.statusCode, ms: Date.now() - started }));
});

server.listen(config.port, () => console.log(`API listening on :${config.port}`));
