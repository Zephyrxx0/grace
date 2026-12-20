import { expect, it } from 'vitest';
import { handler } from '../src/handler';

it('returns the NOT_FOUND envelope', async () => {
  const res = await handler({});
  expect(res.statusCode).toBe(404);
  expect(JSON.parse(res.body)).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } });
});
