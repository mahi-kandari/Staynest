import test from 'node:test';
import assert from 'node:assert/strict';
import { requireHost } from '../src/middleware/hostMiddleware.js';

test('host-only routes reject guests and allow hosts and administrators', () => {
  const responseFor = (role) => {
    let statusCode = 200;
    let body;
    let nextCalled = false;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    };

    requireHost({ user: { role } }, res, () => {
      nextCalled = true;
    });

    return { statusCode, body, nextCalled };
  };

  assert.deepEqual(responseFor('guest'), {
    statusCode: 403,
    body: {
      success: false,
      message: 'Only hosts and administrators can access host tools',
    },
    nextCalled: false,
  });
  assert.equal(responseFor('host').nextCalled, true);
  assert.equal(responseFor('admin').nextCalled, true);
});
