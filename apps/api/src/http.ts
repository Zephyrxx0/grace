export interface HttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export function jsonResponse(statusCode: number, payload: unknown): HttpResult {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  };
}

export function errorResponse(statusCode: number, code: string, message: string): HttpResult {
  return jsonResponse(statusCode, { error: { code, message } });
}
