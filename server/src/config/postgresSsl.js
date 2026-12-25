import { readFileSync } from 'node:fs';
import { isLocalEnv } from './localEnv.js';

export const getPostgresSslConfig = (env = process.env) => {
  const enabled = env.PGSSL === 'true';
  if (env.NODE_ENV === 'production' && !enabled) {
    // Real deployment: fail fast. Local Mac with NODE_ENV=production
    // copied into .env: warn and boot, local Postgres has no SSL.
    if (!isLocalEnv(env)) {
      throw new Error('PGSSL=true is required in production');
    }
    console.warn(
      'WARNING: NODE_ENV=production but PGSSL is not true and the database '
      + 'is local, so SSL is disabled for this local run. Set '
      + 'NODE_ENV=development in server/.env for local work; keep '
      + 'PGSSL=true on the real deployment.',
    );
    return undefined;
  }
  if (!enabled) return undefined;

  return {
    rejectUnauthorized: true,
    ...(env.PGSSL_CA ? { ca: readFileSync(env.PGSSL_CA, 'utf8') } : {}),
  };
};
