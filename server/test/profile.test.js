import test from 'node:test';
import assert from 'node:assert/strict';
import { serializePublicProfile, serializeUser } from '../src/utils/serializers.js';
import { validateProfileUpdate, PROFILE_LIMITS } from '../src/utils/profile.js';

const hostRow = {
  id: 'u1',
  name: 'Sarah',
  email: 'sarah@example.com',
  password: 'hashed-secret',
  role: 'host',
  avatar: 'https://res.cloudinary.com/demo/image/upload/v1/staynest/avatars/u1/pic.jpg',
  phone: '+91 98765 43210',
  bio: 'Hosting near the hills.',
  location: 'Haldwani, Uttarakhand',
  languages: 'Hindi, English',
  work: 'Homestay host',
  host_verified: true,
  created_at: '2026-11-25T00:00:00.000Z',
  listings_count: '2',
  host_review_count: '0',
  host_review_rating: null,
  stay_reviews_count: '4',
  stay_rating: '4.75',
  host_communication: null,
  host_hospitality: null,
  host_accuracy: null,
};

test('public profile hides email, phone and password from other viewers', () => {
  const profile = serializePublicProfile(hostRow, { isSelf: false });
  assert.equal(profile.email, undefined);
  assert.equal(profile.phone, undefined);
  assert.equal(profile.password, undefined);
  assert.equal(profile.isSelf, false);
  // Public fields still present.
  assert.equal(profile.name, 'Sarah');
  assert.equal(profile.location, 'Haldwani, Uttarakhand');
  assert.equal(profile.languages, 'Hindi, English');
  assert.equal(profile.work, 'Homestay host');
  assert.equal(profile.hostVerified, true);
  assert.equal(profile.listingsCount, 2);
});

test('public profile includes email and phone only for the owner', () => {
  const profile = serializePublicProfile(hostRow, { isSelf: true });
  assert.equal(profile.email, 'sarah@example.com');
  assert.equal(profile.phone, '+91 98765 43210');
  assert.equal(profile.password, undefined);
  assert.equal(profile.isSelf, true);
});

test('public profile stats fall back to stay reviews like host cards', () => {
  const profile = serializePublicProfile(hostRow);
  assert.equal(profile.reviewsCount, 4);
  assert.equal(profile.rating, 4.75);
  assert.equal(profile.ratingSource, 'listing');

  const withHostReviews = serializePublicProfile({
    ...hostRow, host_review_count: '3', host_review_rating: '4.9',
  });
  assert.equal(withHostReviews.reviewsCount, 3);
  assert.equal(withHostReviews.rating, 4.9);
  assert.equal(withHostReviews.ratingSource, 'host');
});

test('serializeUser carries the new profile fields for the owner', () => {
  const user = serializeUser(hostRow);
  assert.equal(user.location, 'Haldwani, Uttarakhand');
  assert.equal(user.languages, 'Hindi, English');
  assert.equal(user.work, 'Homestay host');
});

test('profile update validation trims, sanitises and caps fields', () => {
  const { updates, error } = validateProfileUpdate({
    name: '  Sarah  ',
    bio: 'Loves hosting.',
    location: 'Haldwani',
    languages: 'Hindi, English',
    work: 'Teacher',
    phone: '+91 98765 43210',
    // Must be ignored, never applied:
    email: 'new@example.com',
    role: 'admin',
    host_verified: true,
  });
  assert.equal(error, undefined);
  const byColumn = Object.fromEntries(updates);
  assert.equal(byColumn.name, 'Sarah');
  assert.equal(byColumn.bio, 'Loves hosting.');
  assert.equal(byColumn.location, 'Haldwani');
  assert.equal(byColumn.email, undefined);
  assert.equal(byColumn.role, undefined);
  assert.equal(byColumn.host_verified, undefined);
});

test('profile update validation rejects empty name and overlong bio', () => {
  assert.match(validateProfileUpdate({ name: '   ' }).error, /Name is required/);
  assert.match(
    validateProfileUpdate({ bio: 'x'.repeat(PROFILE_LIMITS.bio + 1) }).error,
    /Bio must be 500 characters or fewer/
  );
  assert.match(
    validateProfileUpdate({ location: 'x'.repeat(PROFILE_LIMITS.location + 1) }).error,
    /Location must be/
  );
  assert.match(validateProfileUpdate({ phone: 'call-me' }).error, /valid phone/);
  // Clearing optional fields is allowed.
  assert.deepEqual(validateProfileUpdate({ bio: '', location: '' }).updates, [
    ['bio', ''],
    ['location', ''],
  ]);
});
