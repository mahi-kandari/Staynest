import { sanitiseBrandText } from './brandText.js';

// Profile fields a user can edit about themselves. Email is the login
// identity and stays read-only; role and host verification are never
// user-editable. Length caps keep the public profile page tidy and
// stop abuse of the free-text fields.
export const PROFILE_LIMITS = {
  name: 80,
  bio: 500,
  location: 120,
  languages: 120,
  work: 120,
  phone: 20,
};

const TEXT_FIELDS = [
  // [request field, db column, label]
  ['bio', 'bio', 'Bio'],
  ['location', 'location', 'Location'],
  ['languages', 'languages', 'Languages'],
  ['work', 'work', 'Work'],
];

// Validate an update-profile payload (JSON or multipart form fields,
// so values arrive as strings). Returns { updates: [[column, value]] }
// or { error: message }. Unknown fields (email, role, ...) are ignored
// rather than applied.
export const validateProfileUpdate = (body = {}) => {
  const updates = [];

  if (body.name !== undefined) {
    const name = sanitiseBrandText(String(body.name ?? '')).trim();
    if (!name) return { error: 'Name is required' };
    if (name.length > PROFILE_LIMITS.name) {
      return { error: `Name must be ${PROFILE_LIMITS.name} characters or fewer` };
    }
    updates.push(['name', name]);
  }

  for (const [field, column, label] of TEXT_FIELDS) {
    if (body[field] === undefined) continue;
    const value = sanitiseBrandText(String(body[field] ?? '')).trim();
    if (value.length > PROFILE_LIMITS[field]) {
      return { error: `${label} must be ${PROFILE_LIMITS[field]} characters or fewer` };
    }
    updates.push([column, value]);
  }

  if (body.phone !== undefined) {
    const phone = String(body.phone ?? '').trim();
    if (phone && !/^[+\d][\d\s()-]{5,19}$/.test(phone)) {
      return { error: 'Enter a valid phone number' };
    }
    updates.push(['phone', phone]);
  }

  return { updates };
};
