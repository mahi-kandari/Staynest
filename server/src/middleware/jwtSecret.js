import jwt from 'jsonwebtoken';
import { isLocalEnv } from '../config/localEnv.js';

// Single place that reads/validates JWT_SECRET and pins the signing
// algorithm. HS256 is pinned on verify so a token cannot downgrade
// to alg=none or confuse the verifier with a different algorithm
// family. In production a short or placeholder secret is a startup
// failure (anyone who has seen the repo could forge tokens); in
// development it only warns so local setups keep working.

export const JWT_ALGORITHM = 'HS256';
export const MIN_JWT_SECRET_LENGTH = 32;

const PLACEHOLDER_SECRETS = new Set([
  'replace-with-a-long-random-secret',
  'your-jwt-secret',
  'your-secret',
  'jwt-secret',
  'secret',
  'changeme',
  'change-me',
  'password',
  'staynest-secret',
]);

export const validateJwtSecret = (secret, nodeEnv) => {
  if (typeof secret !== 'string' || !secret) {
    return { ok: false, error: 'JWT_SECRET must be configured' };
  }
  const weak = secret.length < MIN_JWT_SECRET_LENGTH
    || PLACEHOLDER_SECRETS.has(secret.trim().toLowerCase());
  if (!weak) return { ok: true };
  const message = `JWT_SECRET is weak: use a random secret of at least ${MIN_JWT_SECRET_LENGTH} characters (e.g. "openssl rand -hex 32")`;
  if (nodeEnv === 'production') return { ok: false, error: message };
  return { ok: true, warning: `WARNING: ${message}. This is only tolerated outside production.` };
};

let warnedForSecret = null;

// Dev-only fallback so a missing JWT_SECRET never bricks local boot.
// Never used on a real deployment: production + non-local still throws.
const DEV_FALLBACK_SECRET = 'staynest-dev-only-secret-do-not-use-in-production';

export const getJwtSecret = (env = process.env) => {
  const local = isLocalEnv(env);
  const effectiveEnv = local && env.NODE_ENV === 'production'
    ? 'development'
    : env.NODE_ENV;
  const { ok, error, warning } = validateJwtSecret(env.JWT_SECRET, effectiveEnv);
  if (!ok) {
    if (effectiveEnv === 'production') {
      throw new Error(
        `${error}. Set a strong JWT_SECRET in the deployment environment `
        + '(e.g. "openssl rand -hex 32") and restart.',
      );
    }
    // Missing secret outside production: warn loudly, boot with the
    // dev fallback so listings/auth work locally.
    if (warnedForSecret !== env.JWT_SECRET) {
      warnedForSecret = env.JWT_SECRET;
      console.warn(
        'WARNING: JWT_SECRET is not set; using a dev-only fallback secret. '
        + 'Set JWT_SECRET in server/.env (e.g. "openssl rand -hex 32"). '
        + 'Never use the fallback in production.',
      );
    }
    return DEV_FALLBACK_SECRET;
  }
  if (warning && warnedForSecret !== env.JWT_SECRET) {
    warnedForSecret = env.JWT_SECRET;
    console.warn(warning);
    if (local && env.NODE_ENV === 'production') {
      console.warn(
        'NODE_ENV=production with a local database: treating this as a '
        + 'local run. Set NODE_ENV=development in server/.env for local '
        + 'work, and a strong JWT_SECRET on the real deployment.',
      );
    }
  }
  return env.JWT_SECRET;
};

export const signAuthToken = (id, secret = getJwtSecret()) => jwt.sign(
  { id },
  secret,
  { algorithm: JWT_ALGORITHM, expiresIn: '30d' },
);

export const verifyAuthToken = (token, secret = getJwtSecret()) => jwt.verify(
  token,
  secret,
  { algorithms: [JWT_ALGORITHM] },
);
