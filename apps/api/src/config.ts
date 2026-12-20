export type AppConfig = {
  appEnv: string;
  demoMode: boolean;
  tableName: string;
  sessionSecret: string;
  allowedOrigin: string;
  dynamodbEndpoint: string | undefined;
  port: number;
};

type Options = { requireSessionSecret?: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env, opts: Options = {}): AppConfig {
  const requireSecret = opts.requireSessionSecret ?? true;
  const problems: string[] = [];
  const tableName = env.TABLE_NAME ?? '';
  const sessionSecret = env.SESSION_SECRET ?? '';
  const demoRaw = env.DEMO_MODE ?? 'true';

  if (!tableName) problems.push('TABLE_NAME is required');
  if (requireSecret && sessionSecret.length < 32) problems.push('SESSION_SECRET must be at least 32 characters');
  if (demoRaw !== 'true' && demoRaw !== 'false') problems.push("DEMO_MODE must be 'true' or 'false'");
  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join('; ')}`);

  return {
    appEnv: env.APP_ENV ?? 'local',
    demoMode: demoRaw === 'true',
    tableName,
    sessionSecret,
    allowedOrigin: env.ALLOWED_ORIGIN ?? 'http://localhost:3000',
    dynamodbEndpoint: env.DYNAMODB_ENDPOINT || undefined,
    port: Number(env.PORT ?? 4000),
  };
}
