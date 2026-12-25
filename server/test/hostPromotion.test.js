import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createListingAndPromoteHost,
  promoteGuestToHost,
  roleAfterListingCreation,
} from '../src/utils/hostPromotion.js';
import { DEFAULT_CANCELLATION_POLICY, resolveCancellationPolicy } from '../src/utils/serializers.js';

// Fake transaction client: records queries, simulates the
// UPDATE ... WHERE role='guest' semantics against a user row.
const fakeClient = (user) => {
  const queries = [];
  return {
    queries,
    async query(sql, params) {
      queries.push(sql);
      if (sql.includes("UPDATE users SET role = 'host'")) {
        if (user.role !== 'guest') return { rows: [] };
        user.role = 'host';
        return { rows: [{ ...user }] };
      }
      if (sql.includes('SELECT') && sql.includes('FROM users')) {
        return { rows: [{ ...user }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
};

test('roleAfterListingCreation promotes only guests', () => {
  assert.equal(roleAfterListingCreation('guest'), 'host');
  assert.equal(roleAfterListingCreation('host'), 'host');
  assert.equal(roleAfterListingCreation('admin'), 'admin');
});

test('guest is promoted to host on successful listing creation', async () => {
  const user = { id: 'u1', name: 'Ivy', role: 'guest', host_verified: false };
  const client = fakeClient(user);
  const result = await createListingAndPromoteHost(client, {
    userId: 'u1',
    insertListing: async () => ({ id: 'listing-1' }),
  });
  assert.equal(result.promoted, true);
  assert.equal(result.user.role, 'host');
  // Promotion never touches verification.
  assert.equal(result.user.host_verified, false);
  assert.equal(result.listing.id, 'listing-1');
});

test('existing host stays host and is not re-promoted', async () => {
  const user = { id: 'u2', name: 'Host', role: 'host', host_verified: true };
  const client = fakeClient(user);
  const result = await createListingAndPromoteHost(client, {
    userId: 'u2',
    insertListing: async () => ({ id: 'listing-2' }),
  });
  assert.equal(result.promoted, false);
  assert.equal(result.user.role, 'host');
  assert.equal(result.user.host_verified, true);
});

test('admin stays admin', async () => {
  const user = { id: 'u3', name: 'Admin', role: 'admin', host_verified: false };
  const client = fakeClient(user);
  const { user: updated, promoted } = await promoteGuestToHost(client, 'u3');
  assert.equal(promoted, false);
  assert.equal(updated.role, 'admin');
});

test('failed listing insert never promotes the guest', async () => {
  const user = { id: 'u4', name: 'Guest', role: 'guest', host_verified: false };
  const client = fakeClient(user);
  await assert.rejects(
    createListingAndPromoteHost(client, {
      userId: 'u4',
      insertListing: async () => { throw new Error('insert failed'); },
    }),
    /insert failed/
  );
  assert.equal(user.role, 'guest');
  assert.equal(client.queries.length, 0);
});

test('cancellation policy resolves to known options or the default', () => {
  const flexible = 'Flexible: full refund up to 24 hours before check-in; after that, the first night is non-refundable.';
  assert.equal(resolveCancellationPolicy(flexible), flexible);
  assert.equal(resolveCancellationPolicy('whatever I want'), DEFAULT_CANCELLATION_POLICY);
  assert.equal(resolveCancellationPolicy(undefined), DEFAULT_CANCELLATION_POLICY);
});
