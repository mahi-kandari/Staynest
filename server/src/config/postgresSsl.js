import { readFileSync } from 'node:fs';

export const getPostgresSslConfig = (env = process.env) => {
  const enabled = env.PGSSL === 'true';
  if (env.NODE_ENV === 'production' && !enabled) {
    throw new Error('PGSSL=true is required in production');
  }
  if (!enabled) return undefined;

  return {
    rejectUnauthorized: true,
    ...(env.PGSSL_CA ? { ca: readFileSync(env.PGSSL_CA, 'utf8') } : {}),
  };
};
