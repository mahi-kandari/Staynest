// Detect a local development setup even when NODE_ENV=production was
// copied into a local .env. Production safety checks (strong JWT
// secret, PGSSL) must still fail fast on a real deployment, but they
// should not brick `npm run dev` on Ivy's Mac: there they warn with
// an actionable message instead of crashing before the server listens.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export const isLocalDatabaseUrl = (databaseUrl) => {
  if (typeof databaseUrl !== 'string' || !databaseUrl) return false;
  try {
    return LOCAL_HOSTS.has(new URL(databaseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
};

export const isLocalEnv = (env = process.env) => {
  // A real hosted deployment is never "local", whatever the URLs say.
  if (env.RENDER || env.VERCEL || env.FLY_APP_NAME || env.RAILWAY_ENVIRONMENT) {
    return false;
  }
  if (isLocalDatabaseUrl(env.DATABASE_URL)) return true;
  const clientUrl = typeof env.CLIENT_URL === 'string' ? env.CLIENT_URL : '';
  return /(^|[,\s])https?:\/\/(localhost|127\.0\.0\.1)([:/,\s]|$)/.test(clientUrl);
};
