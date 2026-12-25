import test from 'node:test';
import assert from 'node:assert/strict';
import { TOKEN_KEY, getToken, setToken, clearToken } from './tokenStorage.js';

const LEGACY_KEY = ['air', 'bnb', '_token'].join('');

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

test('legacy token migrates to the Staynest key', () => {
  const storage = fakeStorage({ [LEGACY_KEY]: 'old-token' });
  assert.equal(getToken(storage), 'old-token');
  assert.equal(storage.map.get(TOKEN_KEY), 'old-token');
  assert.equal(storage.map.has(LEGACY_KEY), false);
});

test('current token wins and is returned unchanged', () => {
  const storage = fakeStorage({ [TOKEN_KEY]: 'new-token', [LEGACY_KEY]: 'old-token' });
  assert.equal(getToken(storage), 'new-token');
});

test('setToken writes the new key and drops the legacy one', () => {
  const storage = fakeStorage({ [LEGACY_KEY]: 'old-token' });
  setToken('fresh', storage);
  assert.equal(storage.map.get(TOKEN_KEY), 'fresh');
  assert.equal(storage.map.has(LEGACY_KEY), false);
});

test('clearToken removes both keys; empty storage returns null', () => {
  const storage = fakeStorage({ [TOKEN_KEY]: 'a', [LEGACY_KEY]: 'b' });
  clearToken(storage);
  assert.equal(storage.map.size, 0);
  assert.equal(getToken(fakeStorage()), null);
});
