// Pure request-shape validation for auth + notification endpoints.
// Kept dependency-free (no DB/env imports) so it is unit-testable and
// so malformed JSON types (objects/arrays/numbers where strings are
// expected) are rejected with 400 instead of crashing handlers or
// reaching bcrypt/SQL with surprising types.

export const AUTH_LIMITS = {
  name: 80,
  email: 254,
  passwordMin: 8,
  passwordMax: 128,
  // Login stays permissive for existing accounts: passwords set before
  // the 8-character minimum (or longer than today's cap) must still
  // work. The generous cap only stops absurd multi-megabyte inputs
  // being fed to bcrypt.
  loginPasswordMax: 1024,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isPlainObject = (value) => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

export const validateRegisterInput = (body) => {
  if (!isPlainObject(body)) return { error: 'Please provide all required fields' };
  const { name, email, password } = body;
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return { error: 'Please provide all required fields' };
  }
  const trimmedName = name.trim();
  if (!trimmedName) return { error: 'Name is required' };
  if (trimmedName.length > AUTH_LIMITS.name) {
    return { error: `Name must be ${AUTH_LIMITS.name} characters or fewer` };
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length > AUTH_LIMITS.email || !EMAIL_PATTERN.test(normalizedEmail)) {
    return { error: 'Enter a valid email address' };
  }
  if (password.length < AUTH_LIMITS.passwordMin || password.length > AUTH_LIMITS.passwordMax) {
    return {
      error: `Password must be between ${AUTH_LIMITS.passwordMin} and ${AUTH_LIMITS.passwordMax} characters`,
    };
  }
  // Role is deliberately not read from the request: every signup is a
  // guest, and hosting is granted only through the Become a Host
  // wizard. A supplied role (host/admin/anything) is ignored.
  return { value: { name: trimmedName, email: normalizedEmail, password } };
};

export const validateLoginInput = (body) => {
  if (!isPlainObject(body)) return { error: 'Please provide email and password' };
  const { email, password } = body;
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return { error: 'Please provide email and password' };
  }
  if (email.trim().length > AUTH_LIMITS.email || password.length > AUTH_LIMITS.loginPasswordMax) {
    return { error: 'Please provide email and password' };
  }
  // No email-format or password-length policy here: accounts created
  // before those rules existed must still be able to sign in.
  return { value: { email: email.trim().toLowerCase(), password } };
};

export const validateNewPassword = (password) => {
  if (typeof password !== 'string'
    || password.length < AUTH_LIMITS.passwordMin
    || password.length > AUTH_LIMITS.passwordMax) {
    return {
      error: `Password must be between ${AUTH_LIMITS.passwordMin} and ${AUTH_LIMITS.passwordMax} characters`,
    };
  }
  return { value: password };
};

export const MAX_NOTIFICATION_READ_IDS = 200;

// POST /api/notifications/read body contract:
//   { all: true }        -> mark everything read (explicit opt-in)
//   { ids: ['a', 'b'] }  -> mark those (1..200 ids)
// Anything else ({}, { ids: [] }, wrong types, oversized lists) is a
// 400. Previously an empty/absent list silently meant "mark all",
// which turned a malformed client request into a destructive one.
export const parseNotificationReadBody = (body) => {
  if (!isPlainObject(body)) {
    return { error: 'Provide { all: true } or a non-empty ids list' };
  }
  if (body.all === true) return { value: { mode: 'all', ids: [] } };
  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return { error: 'Provide { all: true } or a non-empty ids list' };
  }
  if (body.ids.length > MAX_NOTIFICATION_READ_IDS) {
    return { error: `At most ${MAX_NOTIFICATION_READ_IDS} notification ids per request` };
  }
  const ids = [];
  const seen = new Set();
  for (const id of body.ids) {
    if (typeof id !== 'string' || !id.trim() || id.length > 128) {
      return { error: 'Notification ids must be non-empty strings' };
    }
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return { value: { mode: 'ids', ids } };
};
