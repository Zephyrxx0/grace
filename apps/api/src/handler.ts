import { errorResponse, type HttpResult } from './http';

export const handler = async (_event: unknown): Promise<HttpResult> =>
  errorResponse(404, 'NOT_FOUND', 'Not found');
