import test from 'node:test';
import assert from 'node:assert/strict';

// db.js reads DATABASE_URL at import; stub it before importing.
process.env.DATABASE_URL = process.env.DATABASE_URL
  || 'postgresql://user:pass@localhost:5432/staynest_test';

const { splitSqlStatements } = await import('../src/config/db.js');
const { isLocalEnv, isLocalDatabaseUrl } = await import('../src/config/localEnv.js');
const { getPostgresSslConfig } = await import('../src/config/postgresSsl.js');
const { getJwtSecret } = await import('../src/middleware/jwtSecret.js');

test('splitSqlStatements keeps DO $$ bodies and strings intact', () => {
  const script = `
    CREATE TABLE IF NOT EXISTS t (id TEXT);
    DO $$ BEGIN RAISE NOTICE 'a;b'; END $$;
    ALTER TABLE t ADD COLUMN IF NOT EXISTS note TEXT DEFAULT 'x;y';
  `;
  const statements = splitSqlStatements(script);
  assert.equal(statements.length, 3);
  assert.match(statements[1], /DO \$\$/);
  assert.match(statements[2], /'x;y'/);
});

test('local env detection', () => {
  assert.equal(isLocalDatabaseUrl('postgresql://u:p@localhost:5432/db'), true);
  assert.equal(isLocalDatabaseUrl('postgresql://u:p@127.0.0.1:5432/db'), true);
  assert.equal(isLocalDatabaseUrl('postgresql://u:p@ep-x.neon.tech/db'), false);
  assert.equal(isLocalEnv({ DATABASE_URL: 'postgresql://u:p@localhost/db', RENDER: 'true' }), false);
  assert.equal(isLocalEnv({ CLIENT_URL: 'http://localhost:5174' }), true);
});

test('PGSSL: production+local warns and boots, production+remote throws', () => {
  assert.equal(getPostgresSslConfig({
    NODE_ENV: 'production',
    PGSSL: 'false',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  }), undefined);
  assert.throws(
    () => getPostgresSslConfig({
      NODE_ENV: 'production',
      PGSSL: 'false',
      DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db',
    }),
    /PGSSL=true is required in production/,
  );
});

test('JWT: missing/short secret warns locally, throws on real production', () => {
  // Missing in development: dev fallback, no crash.
  assert.ok(getJwtSecret({ NODE_ENV: 'development' }).length >= 32);
  // Short secret with NODE_ENV=production on a local DB: tolerated.
  assert.equal(getJwtSecret({
    NODE_ENV: 'production',
    JWT_SECRET: 'short',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  }), 'short');
  // Weak secret on a real deployment: fail fast.
  assert.throws(
    () => getJwtSecret({
      NODE_ENV: 'production',
      JWT_SECRET: 'short',
      DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db',
    }),
    /JWT_SECRET is weak/,
  );
  assert.throws(
    () => getJwtSecret({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db',
    }),
    /JWT_SECRET must be configured/,
  );
});
