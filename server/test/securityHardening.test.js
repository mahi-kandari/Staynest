import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { publicAddress, roundCoordinate, serializeListing } from '../src/utils/serializers.js';
import {
  parseNotificationReadBody,
  validateLoginInput,
  validateNewPassword,
  validateRegisterInput,
} from '../src/middleware/requestValidation.js';
import {
  signAuthToken,
  validateJwtSecret,
  verifyAuthToken,
} from '../src/middleware/jwtSecret.js';
import { createCorsOriginHandler } from '../src/config/cors.js';
import { applySecurityHeaders } from '../src/middleware/securityHeaders.js';
import { errorHandler, uploadErrorMessage } from '../src/middleware/errorHandler.js';
import { assertSeedAllowed, isSeedAllowed, resolveSeedPassword } from '../src/seed/seedGuard.js';
import { ALLOWED_IMAGE_FORMATS } from '../src/services/imageStorage.js';

const listingRow = {
  id: 'l1', title: 'T', description: 'D', category: 'Villas', property_type: 'Villa',
  address: '14 Secret Lane, Near The Temple', city: 'Jaipur', state: 'Rajasthan',
  country: 'India', price: '5000', cleaning_fee: '0', service_fee: '0',
  guests: 4, bedrooms: 2, beds: 2, bathrooms: '2', amenities: [], images: [],
  host_id: 'h1', rating: '4.8', review_count: 10, host_name: 'Host',
  host_email: 'host@example.com', host_phone: '+91 99999 99999',
  host_avatar: '', host_verified: true,
  latitude: '26.91241', longitude: '75.78731',
};

test('public listing payload hides host PII, street address and exact pin', () => {
  const listing = serializeListing(listingRow);
  assert.equal(listing.host.email, undefined);
  assert.equal(listing.host.phone, undefined);
  assert.equal(listing.location.address, 'Jaipur, Rajasthan, India');
  assert.equal(listing.location.city, 'Jaipur');
  assert.equal(listing.latitude, 26.91);
  assert.equal(listing.longitude, 75.79);
});

test('exactLocation opt-in (booking parties) keeps address and pin, still no host PII', () => {
  const listing = serializeListing(listingRow, { exactLocation: true });
  assert.equal(listing.location.address, '14 Secret Lane, Near The Temple');
  assert.equal(listing.latitude, 26.91241);
  assert.equal(listing.host.email, undefined);
});

test('coordinate rounding and public address helpers', () => {
  assert.equal(roundCoordinate(null), null);
  assert.equal(roundCoordinate('nope'), null);
  assert.equal(roundCoordinate(-33.8568), -33.86);
  assert.equal(publicAddress({ city: 'Goa', state: '', country: 'India' }), 'Goa, India');
  assert.equal(publicAddress({}), '');
});

test('register validation enforces types, caps and password bounds, ignores role', () => {
  const ok = validateRegisterInput({
    name: '  Ivy  ', email: ' IVY@Example.com ', password: 'long-enough', role: 'admin',
  });
  assert.deepEqual(ok.value, { name: 'Ivy', email: 'ivy@example.com', password: 'long-enough' });
  assert.match(validateRegisterInput({ name: 42, email: 'a@b.co', password: 'long-enough' }).error, /required/);
  assert.match(validateRegisterInput({ name: 'Ivy', email: 'not-an-email', password: 'long-enough' }).error, /valid email/);
  assert.match(validateRegisterInput({ name: 'x'.repeat(81), email: 'a@b.co', password: 'long-enough' }).error, /80/);
  assert.match(validateRegisterInput({ name: 'Ivy', email: 'a@b.co', password: 'short' }).error, /between 8 and 128/);
  assert.match(validateRegisterInput({ name: 'Ivy', email: 'a@b.co', password: 'x'.repeat(129) }).error, /between 8 and 128/);
  assert.match(validateRegisterInput(null).error, /required/);
  assert.match(validateRegisterInput(['Ivy']).error, /required/);
});

test('login validation keeps legacy accounts working', () => {
  // Short pre-policy password and unvalidated legacy email still pass
  // shape validation; credential checking decides the outcome.
  assert.deepEqual(
    validateLoginInput({ email: 'Old@Example.com', password: 'abc' }).value,
    { email: 'old@example.com', password: 'abc' },
  );
  assert.match(validateLoginInput({ email: { $gt: '' }, password: 'x' }).error, /email and password/);
  assert.match(validateLoginInput({ email: 'a@b.co', password: 12345678 }).error, /email and password/);
  assert.match(validateNewPassword('short').error, /between 8 and 128/);
  assert.equal(validateNewPassword('long-enough').value, 'long-enough');
});

test('notification read requires explicit all or a capped ids list', () => {
  assert.deepEqual(parseNotificationReadBody({ all: true }).value, { mode: 'all', ids: [] });
  assert.deepEqual(
    parseNotificationReadBody({ ids: ['a', 'b', 'a'] }).value,
    { mode: 'ids', ids: ['a', 'b'] },
  );
  assert.match(parseNotificationReadBody({}).error, /all: true/);
  assert.match(parseNotificationReadBody({ ids: [] }).error, /all: true/);
  assert.match(parseNotificationReadBody({ all: 'true' }).error, /all: true/);
  assert.match(
    parseNotificationReadBody({ ids: Array.from({ length: 201 }, (_, i) => `n${i}`) }).error,
    /200/,
  );
  assert.match(parseNotificationReadBody({ ids: [42] }).error, /non-empty strings/);
  assert.match(parseNotificationReadBody(null).error, /all: true/);
});

test('JWT secret policy: production fails weak/placeholder, dev warns', () => {
  assert.equal(validateJwtSecret('x'.repeat(40), 'production').ok, true);
  assert.equal(validateJwtSecret('short', 'production').ok, false);
  assert.equal(validateJwtSecret('replace-with-a-long-random-secret', 'production').ok, false);
  assert.equal(validateJwtSecret('', 'development').ok, false);
  const dev = validateJwtSecret('short', 'development');
  assert.equal(dev.ok, true);
  assert.match(dev.warning, /weak/);
});

test('auth tokens are HS256-pinned on sign and verify', () => {
  const secret = 'test-secret-that-is-long-enough-123456';
  const token = signAuthToken('user-1', secret);
  assert.equal(verifyAuthToken(token, secret).id, 'user-1');
  const otherAlg = jwt.sign({ id: 'user-1' }, secret, { algorithm: 'HS384' });
  assert.throws(() => verifyAuthToken(otherAlg, secret));
  const noneAlg = jwt.sign({ id: 'user-1' }, '', { algorithm: 'none' });
  assert.throws(() => verifyAuthToken(noneAlg, secret));
});

test('CORS rejection is an exposed 403, not a 500', () => {
  const handler = createCorsOriginHandler({
    allowedOrigins: ['https://staynest.example'],
    nodeEnv: 'production',
  });
  handler('https://evil.example', (error) => {
    assert.equal(error.status, 403);
    assert.equal(error.expose, true);
  });
});

test('security headers include HSTS only in production', () => {
  const collect = (nodeEnv) => {
    const headers = {};
    applySecurityHeaders({ setHeader: (k, v) => { headers[k] = v; } }, { nodeEnv });
    return headers;
  };
  const prod = collect('production');
  assert.equal(prod['X-Content-Type-Options'], 'nosniff');
  assert.equal(prod['X-Frame-Options'], 'DENY');
  assert.equal(prod['Referrer-Policy'], 'no-referrer');
  assert.match(prod['Strict-Transport-Security'], /max-age=31536000/);
  assert.equal(collect('development')['Strict-Transport-Security'], undefined);
});

const fakeRes = () => ({
  statusCode: null,
  body: null,
  headersSent: false,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

test('error handler never leaks internal error detail', () => {
  const res = fakeRes();
  errorHandler(new Error('relation "users" does not exist at /srv/app/db.js:42'), {}, res, () => {});
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.message, 'Internal Server Error');

  const corsRes = fakeRes();
  const corsError = new Error('Origin is not allowed by CORS');
  corsError.status = 403;
  corsError.expose = true;
  errorHandler(corsError, {}, corsRes, () => {});
  assert.equal(corsRes.statusCode, 403);
  assert.equal(corsRes.body.message, 'Origin is not allowed by CORS');

  const uploadRes = fakeRes();
  const multerError = new Error('File too large');
  multerError.name = 'MulterError';
  multerError.code = 'LIMIT_FILE_SIZE';
  errorHandler(multerError, {}, uploadRes, () => {});
  assert.equal(uploadRes.statusCode, 400);
  assert.match(uploadRes.body.message, /5 MB/);
  assert.match(uploadErrorMessage(multerError), /5 MB/);
});

test('seed guard refuses production without explicit opt-in', () => {
  assert.equal(isSeedAllowed({ NODE_ENV: 'development' }), true);
  assert.equal(isSeedAllowed({ NODE_ENV: 'production' }), false);
  assert.equal(isSeedAllowed({ NODE_ENV: 'production', ALLOW_PROD_SEED: '1' }), true);
  assert.throws(() => assertSeedAllowed('seed.js', { NODE_ENV: 'production' }), /ALLOW_PROD_SEED/);
  assert.equal(resolveSeedPassword('SEED_HOST_PASSWORD', {}), null);
  assert.equal(
    resolveSeedPassword('SEED_HOST_PASSWORD', { SEED_HOST_PASSWORD: 'a-good-password' }),
    'a-good-password',
  );
  assert.throws(
    () => resolveSeedPassword('SEED_HOST_PASSWORD', { SEED_HOST_PASSWORD: 'short' }),
    /at least 8/,
  );
});

test('cloudinary uploads are restricted to jpg/png/webp', () => {
  assert.deepEqual(ALLOWED_IMAGE_FORMATS, ['jpg', 'png', 'webp']);
});
