import test from 'node:test';
import assert from 'node:assert/strict';
import { getPostgresSslConfig } from '../src/config/postgresSsl.js';

test('requires PostgreSQL TLS in production and verifies its certificate', () => {
  assert.throws(
    () => getPostgresSslConfig({ NODE_ENV: 'production', PGSSL: 'false' }),
    /PGSSL=true is required in production/
  );
  assert.deepEqual(
    getPostgresSslConfig({ NODE_ENV: 'production', PGSSL: 'true' }),
    { rejectUnauthorized: true }
  );
  assert.equal(getPostgresSslConfig({ NODE_ENV: 'development', PGSSL: 'false' }), undefined);
});
