import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin } from '../src/middleware/adminMiddleware.js';
import {
  isSuspended, parsePagination, validateAdminUserPatch, clampTotalRooms,
} from '../src/utils/admin.js';

const runRequireAdmin = (user) => {
  let statusCode = 200;
  let body;
  let nextCalled = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };
  requireAdmin({ user }, res, () => { nextCalled = true; });
  return { statusCode, body, nextCalled };
};

test('requireAdmin: no user is 401, guest/host are 403, admin passes', () => {
  assert.equal(runRequireAdmin(undefined).statusCode, 401);
  assert.equal(runRequireAdmin(null).statusCode, 401);
  assert.equal(runRequireAdmin({ role: 'guest' }).statusCode, 403);
  assert.equal(runRequireAdmin({ role: 'host' }).statusCode, 403);
  assert.equal(runRequireAdmin({ role: 'guest' }).nextCalled, false);
  assert.equal(runRequireAdmin({ role: 'admin' }).nextCalled, true);
});

test('suspension flag drives the login/token block', () => {
  assert.equal(isSuspended({ suspended_at: null }), false);
  assert.equal(isSuspended({}), false);
  assert.equal(isSuspended({ suspended_at: new Date().toISOString() }), true);
});

test('admin user patch validation and self-protection', () => {
  assert.deepEqual(
    validateAdminUserPatch({ role: 'host' }, { actorId: 'a', targetId: 'b' }),
    { updates: { role: 'host' } },
  );
  assert.ok(validateAdminUserPatch({ role: 'superuser' }, {}).error);
  assert.ok(validateAdminUserPatch({}, {}).error);
  assert.ok(validateAdminUserPatch({ suspended: 'yes' }, {}).error);
  // Admin cannot suspend or demote themselves.
  assert.ok(validateAdminUserPatch(
    { suspended: true }, { actorId: 'a', targetId: 'a' },
  ).error);
  assert.ok(validateAdminUserPatch(
    { role: 'guest' }, { actorId: 'a', targetId: 'a' },
  ).error);
  assert.deepEqual(
    validateAdminUserPatch({ role: 'admin' }, { actorId: 'a', targetId: 'a' }),
    { updates: { role: 'admin' } },
  );
});

test('pagination and room clamping stay in bounds', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(parsePagination({ page: 3, limit: 500 }), { page: 3, limit: 50, offset: 100 });
  assert.equal(clampTotalRooms(0), 1);
  assert.equal(clampTotalRooms(250), 100);
  assert.equal(clampTotalRooms('nope'), null);
});
