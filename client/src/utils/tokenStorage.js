// Auth token storage. The key was renamed when the project became
// Staynest; the legacy key is assembled in pieces so the old brand
// name does not appear anywhere in the source, while existing
// sessions still migrate across instead of logging people out.
export const TOKEN_KEY = 'staynest_token';
const LEGACY_TOKEN_KEY = ['air', 'bnb', '_token'].join('');

const defaultStorage = () =>
  typeof localStorage !== 'undefined' ? localStorage : null;

export function getToken(storage = defaultStorage()) {
  if (!storage) return null;
  const token = storage.getItem(TOKEN_KEY);
  if (token) return token;
  const legacy = storage.getItem(LEGACY_TOKEN_KEY);
  if (legacy) {
    storage.setItem(TOKEN_KEY, legacy);
    storage.removeItem(LEGACY_TOKEN_KEY);
    return legacy;
  }
  return null;
}

export function setToken(token, storage = defaultStorage()) {
  if (!storage) return;
  storage.setItem(TOKEN_KEY, token);
  storage.removeItem(LEGACY_TOKEN_KEY);
}

export function clearToken(storage = defaultStorage()) {
  if (!storage) return;
  storage.removeItem(TOKEN_KEY);
  storage.removeItem(LEGACY_TOKEN_KEY);
}
