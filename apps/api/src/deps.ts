import type { AppConfig } from './config';
import { createDocClient } from './repo/client';
import { createRepository, type Repository } from './repo';

export type Deps = {
  repo: Repository;
  config: AppConfig;
  now: () => string;
  nowSec?: () => number;
};

export function createDeps(config: AppConfig): Deps {
  const docClient = createDocClient({ endpoint: config.dynamodbEndpoint });
  return {
    repo: createRepository({ tableName: config.tableName, docClient }),
    config,
    now: () => new Date().toISOString(),
  };
}
