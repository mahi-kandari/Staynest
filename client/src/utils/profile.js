// Helpers for the public profile page and navbar avatar.

// Registration assigns a generated placeholder avatar; until the user
// uploads a real photo we show their initial in a pastel circle
// instead (matches the navbar "S" the user already knows).
export const isCustomAvatar = (avatar) => (
  typeof avatar === 'string'
  && avatar.trim() !== ''
  && !avatar.includes('api.dicebear.com')
);

export const profileInitial = (name) => (
  (name || 'S').trim().charAt(0).toUpperCase() || 'S'
);

export const firstName = (name) => (name || '').trim().split(/\s+/)[0] || '';

export const roleLabel = (role) => {
  if (role === 'host' || role === 'admin') return 'Host';
  return 'Guest';
};

export const isHostRole = (role) => role === 'host' || role === 'admin';

// "Joined December 2026" — month/year is enough for a public profile.
export const joinedLabel = (createdAt) => {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return `Joined ${date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`;
};

export const reviewDateLabel = (createdAt) => {
  if (!createdAt) return '';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Deterministic pastel avatar palette: the same person always gets the
// same colour (keyed by user id when available, else name), like the
// colourful initial avatars on leading stay platforms.
export const AVATAR_PALETTES = [
  { background: '#ede9fe', color: '#5b21b6' }, // lavender
  { background: '#ffe4e6', color: '#be123c' }, // rose
  { background: '#d1fae5', color: '#065f46' }, // mint
  { background: '#e0f2fe', color: '#075985' }, // sky
  { background: '#ffedd5', color: '#9a3412' }, // peach
  { background: '#fae8ff', color: '#86198f' }, // lilac
  { background: '#fef9c3', color: '#854d0e' }, // butter
  { background: '#ccfbf1', color: '#115e59' }, // teal
];

export const avatarPalette = (seed) => {
  const key = String(seed || 'staynest');
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
};
