import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CANCELLATION_POLICY,
  serializeListing,
  serializeUser,
} from '../src/utils/serializers.js';

const baseRow = {
  id: 'listing-1',
  title: 'Casa Solana',
  description: 'Beach house',
  category: 'Beachfront',
  property_type: 'Entire villa',
  address: 'Morjim Beach Road',
  city: 'Morjim',
  state: 'Goa',
  country: 'India',
  price: '9500',
  cleaning_fee: '800',
  service_fee: '950',
  check_in_time: '13:00',
  check_out_time: '11:00',
  guests: 8,
  bedrooms: 4,
  beds: 5,
  bathrooms: '3',
  amenities: [],
  images: [],
  host_id: 'host-1',
  rating: '4.9',
  review_count: 12,
  host_name: 'Staynest Curated Host',
  host_email: 'host@staynest.example',
  host_avatar: '',
};

test('verified host passes through on listing and host object', () => {
  const listing = serializeListing({ ...baseRow, host_verified: true, cancellation_policy: null });
  assert.equal(listing.hostVerified, true);
  assert.equal(listing.host.verified, true);
});

test('unverified host is false, never inferred', () => {
  const listing = serializeListing({ ...baseRow, host_verified: false });
  assert.equal(listing.hostVerified, false);
  assert.equal(listing.host.verified, false);
  const legacy = serializeListing({ ...baseRow });
  assert.equal(legacy.hostVerified, false);
});

test('missing cancellation policy falls back to the clear default', () => {
  for (const value of [null, undefined, '', '   ']) {
    const listing = serializeListing({ ...baseRow, cancellation_policy: value });
    assert.equal(listing.cancellationPolicy, DEFAULT_CANCELLATION_POLICY);
  }
  assert.match(DEFAULT_CANCELLATION_POLICY, /Free cancellation for 48 hours/);
});

test('listing-specific cancellation policy is preserved', () => {
  const policy = 'Flexible: full refund up to 24 hours before check-in.';
  const listing = serializeListing({ ...baseRow, cancellation_policy: policy });
  assert.equal(listing.cancellationPolicy, policy);
});

test('serializeUser exposes hostVerified', () => {
  assert.equal(serializeUser({ id: 'u1', host_verified: true }).hostVerified, true);
  assert.equal(serializeUser({ id: 'u2' }).hostVerified, false);
});
