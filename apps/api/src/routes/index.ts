import { needRoutes } from './needs';
import { planRoutes } from './plans';
import { readRoutes } from './reads';
import { sessionRoutes } from './session';
import { stockRoutes } from './stock';
import { taskRoutes } from './tasks';
import type { Route } from './types';

export const ROUTES: Route[] = [...sessionRoutes, ...readRoutes, ...stockRoutes, ...needRoutes, ...planRoutes, ...taskRoutes];
