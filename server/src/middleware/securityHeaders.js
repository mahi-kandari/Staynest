// Minimal security headers, set manually (no extra dependency).
// This is a JSON API: responses must never be sniffed as another
// content type, framed by another site, or leak a referrer. HSTS is
// production-only so local http development is unaffected.

export const applySecurityHeaders = (res, { nodeEnv } = {}) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (nodeEnv === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
};

export const securityHeaders = ({ nodeEnv = process.env.NODE_ENV } = {}) => (req, res, next) => {
  applySecurityHeaders(res, { nodeEnv });
  next();
};
