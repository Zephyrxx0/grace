/** CORS headers for an allowed origin only; never `*`, never credentials. */
export function corsHeaders(origin: string | undefined, allowedOrigin: string): Record<string, string> {
  if (!origin || origin !== allowedOrigin) return { vary: 'Origin' };
  return {
    'access-control-allow-origin': allowedOrigin,
    'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}
