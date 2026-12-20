export type ScriptEnv = {
  tableName: string;
  appEnv: string;
  endpoint: string | undefined;
  region: string;
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Read and validate environment for seed/reset scripts. Refuses production. */
export function scriptEnv(env: NodeJS.ProcessEnv = process.env): ScriptEnv {
  const appEnv = env.APP_ENV ?? 'local';
  if (appEnv === 'production') fail('Refusing to run in production');
  const tableName = env.TABLE_NAME;
  if (!tableName) fail('TABLE_NAME is required');
  const endpoint = env.DYNAMODB_ENDPOINT || undefined;
  if (appEnv === 'demo' && endpoint) fail('DYNAMODB_ENDPOINT is not allowed with APP_ENV=demo');
  return { tableName, appEnv, endpoint, region: env.AWS_REGION ?? 'ap-south-1' };
}
