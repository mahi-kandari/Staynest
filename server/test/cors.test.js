import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCorsOriginHandler,
  isOriginAllowed,
  parseAllowedOrigins,
} from '../src/config/cors.js';

const productionOrigins = parseAllowedOrigins(
  'https://staynest-roan.vercel.app, https://staynest-git-main-mahi-kandaris-projects.vercel.app',
);

test('parseAllowedOrigins splits, trims and defaults', () => {
  assert.deepEqual(productionOrigins, [
    'https://staynest-roan.vercel.app',
    'https://staynest-git-main-mahi-kandaris-projects.vercel.app',
  ]);
  assert.deepEqual(parseAllowedOrigins(undefined), ['http://localhost:5173']);
  assert.deepEqual(parseAllowedOrigins(''), ['http://localhost:5173']);
});

test('development allows localhost and 127.0.0.1 on any port', () => {
  const options = { allowedOrigins: productionOrigins, nodeEnv: 'development' };
  assert.equal(isOriginAllowed('http://localhost:5173', options), true);
  assert.equal(isOriginAllowed('http://localhost:5174', options), true);
  assert.equal(isOriginAllowed('http://127.0.0.1:5174', options), true);
  assert.equal(isOriginAllowed('http://localhost', options), true);
  assert.equal(isOriginAllowed('https://staynest-roan.vercel.app', options), true);
});

test('development still rejects non-local unknown origins', () => {
  const options = { allowedOrigins: productionOrigins, nodeEnv: 'development' };
  assert.equal(isOriginAllowed('https://evil.example.com', options), false);
  assert.equal(isOriginAllowed('http://localhost.evil.example.com', options), false);
  assert.equal(isOriginAllowed('http://192.168.1.10:5174', options), false);
});

test('production only allows CLIENT_URL origins, not localhost', () => {
  const options = { allowedOrigins: productionOrigins, nodeEnv: 'production' };
  assert.equal(isOriginAllowed('https://staynest-roan.vercel.app', options), true);
  assert.equal(isOriginAllowed('http://localhost:5174', options), false);
  assert.equal(isOriginAllowed('http://127.0.0.1:5174', options), false);
});

test('requests without an Origin header are allowed', () => {
  assert.equal(isOriginAllowed(undefined, { allowedOrigins: [], nodeEnv: 'production' }), true);
  assert.equal(isOriginAllowed('', { allowedOrigins: [], nodeEnv: 'production' }), true);
});

test('origin handler reports the CORS error for rejected origins', () => {
  const handler = createCorsOriginHandler({
    allowedOrigins: productionOrigins,
    nodeEnv: 'development',
  });
  handler('http://localhost:5174', (error, allowed) => {
    assert.equal(error, null);
    assert.equal(allowed, true);
  });
  handler('https://evil.example.com', (error) => {
    assert.match(error.message, /Origin is not allowed by CORS/);
  });
});
