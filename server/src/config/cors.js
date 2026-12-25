// CORS origin policy.
//
// Production: only the origins listed in CLIENT_URL (comma-separated) are
// allowed, exactly as before.
//
// Non-production (local development): any http(s)://localhost:<port> or
// http://127.0.0.1:<port> origin is also allowed, so the API keeps working
// when Vite picks a different port (5174, 5175, ...) because 5173 is busy.

const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const parseAllowedOrigins = (clientUrl) =>
  (clientUrl || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const isOriginAllowed = (origin, { allowedOrigins = [], nodeEnv } = {}) => {
  // Non-browser requests (curl, health checks) send no Origin header.
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (nodeEnv !== 'production' && LOCAL_ORIGIN_PATTERN.test(origin)) return true;
  return false;
};

export const createCorsOriginHandler = ({ allowedOrigins = [], nodeEnv } = {}) =>
  (origin, callback) => {
    if (isOriginAllowed(origin, { allowedOrigins, nodeEnv })) {
      return callback(null, true);
    }
    return callback(new Error('Origin is not allowed by CORS'));
  };
