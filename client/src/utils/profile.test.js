import test from 'node:test';
import assert from 'node:assert/strict';
import {
  avatarPalette,
  firstName,
  isCustomAvatar,
  isHostRole,
  joinedLabel,
  profileInitial,
  roleLabel,
} from './profile.js';

test('generated placeholder avatars fall back to the initial', () => {
  assert.equal(isCustomAvatar('https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah'), false);
  assert.equal(isCustomAvatar(''), false);
  assert.equal(isCustomAvatar(null), false);
  assert.equal(
    isCustomAvatar('https://res.cloudinary.com/demo/image/upload/v1/staynest/avatars/u1/pic.jpg'),
    true
  );
  assert.equal(profileInitial('sarah'), 'S');
  assert.equal(profileInitial(''), 'S');
});

test('role labels and joined date for the profile header', () => {
  assert.equal(roleLabel('host'), 'Host');
  assert.equal(roleLabel('admin'), 'Host');
  assert.equal(roleLabel('guest'), 'Guest');
  assert.equal(isHostRole('host'), true);
  assert.equal(isHostRole('guest'), false);
  assert.equal(firstName('Sarah Kandari'), 'Sarah');
  assert.match(joinedLabel('2026-12-01T00:00:00.000Z'), /^Joined December 2026$/);
  assert.equal(joinedLabel(null), null);
  assert.equal(joinedLabel('not-a-date'), null);
});

test('avatar palette is deterministic per person and colourful', () => {
  assert.deepEqual(avatarPalette('user-123'), avatarPalette('user-123'));
  assert.ok(avatarPalette('user-123').background.startsWith('#'));
  const colours = new Set(
    ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((seed) => avatarPalette(seed).background),
  );
  assert.ok(colours.size > 1);
});
