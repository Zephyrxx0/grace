import { readRoutes } from './reads';
import { sessionRoutes } from './session';
import type { Route } from './types';

export const ROUTES: Route[] = [...sessionRoutes, ...readRoutes];
