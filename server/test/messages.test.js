import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMessageInput } from '../src/utils/messages.js';
import { serializeListing, serializeMessage } from '../src/utils/serializers.js';

test('message validation accepts a normal guest message', () => {
  const result = validateMessageInput({
    listingId: 'listing-1', body: '  Hi! Is early check-in possible?  ',
    senderId: 'guest-1', hostId: 'host-1',
  });
  assert.deepEqual(result, { value: { listingId: 'listing-1', body: 'Hi! Is early check-in possible?' } });
});

test('message validation rejects empty, oversized and own-listing messages', () => {
  assert.match(validateMessageInput({ listingId: 'l', body: '   ', senderId: 'g', hostId: 'h' }).error, /Write a message/);
  assert.match(validateMessageInput({ listingId: 'l', body: 'x'.repeat(2001), senderId: 'g', hostId: 'h' }).error, /2,000/);
  assert.match(validateMessageInput({ listingId: 'l', body: 'hi', senderId: 'h', hostId: 'h' }).error, /own listing/);
  assert.match(validateMessageInput({ body: 'hi', senderId: 'g', hostId: 'h' }).error, /choose a listing/);
});

test('serializeMessage shapes inbox rows', () => {
  const message = serializeMessage({
    id: 'm1', listing_id: 'l1', listing_title: 'Casa Solana', listing_city: 'Morjim',
    sender_id: 'g1', sender_name: 'Ivy', sender_avatar: '', host_id: 'h1',
    body: 'Hello', created_at: '2026-12-25T00:00:00Z',
  });
  assert.equal(message.listing.title, 'Casa Solana');
  assert.equal(message.sender.name, 'Ivy');
  assert.equal(message.body, 'Hello');
});

test('listing serializer exposes host stats, coords and house rules', () => {
  const listing = serializeListing({
    id: 'l1', title: 'T', description: 'D', category: 'Villas', property_type: 'Villa',
    address: '', city: 'Jaipur', state: 'Rajasthan', country: 'India', price: '5000',
    cleaning_fee: '0', service_fee: '0', check_in_time: '14:00', check_out_time: '11:00',
    guests: 4, bedrooms: 2, beds: 2, bathrooms: '2', amenities: [], images: [],
    host_id: 'h1', rating: '4.8', review_count: 10, host_name: 'Praveen Kumar',
    host_email: 'p@example.com', host_avatar: '', host_verified: true,
    host_created_at: '2026-03-01T00:00:00Z', host_bio: 'Hosting since spring.',
    host_reviews_count: '7', host_rating: '4.714',
    latitude: '26.9124', longitude: '75.7873', house_rules: 'No smoking inside.',
    cancellation_policy: null,
  });
  assert.equal(listing.host.since, '2026-03-01T00:00:00Z');
  assert.equal(listing.host.bio, 'Hosting since spring.');
  assert.equal(listing.host.reviewsCount, 7);
  assert.ok(Math.abs(listing.host.rating - 4.714) < 0.001);
  assert.equal(listing.latitude, 26.9124);
  assert.equal(listing.longitude, 75.7873);
  assert.equal(listing.houseRules, 'No smoking inside.');
});

test('missing coords/rules/stats stay null or absent, never faked', () => {
  const listing = serializeListing({
    id: 'l1', title: 'T', description: 'D', category: 'Villas', property_type: 'Villa',
    address: '', city: 'Jaipur', state: '', country: 'India', price: '5000',
    cleaning_fee: '0', service_fee: '0', check_in_time: '14:00', check_out_time: '11:00',
    guests: 4, bedrooms: 2, beds: 2, bathrooms: '2', amenities: [], images: [],
    host_id: 'h1', rating: '0', review_count: 0, host_name: 'Host',
    host_email: 'h@example.com', host_avatar: '', host_verified: false,
    latitude: null, longitude: null, house_rules: '  ', cancellation_policy: null,
  });
  assert.equal(listing.latitude, null);
  assert.equal(listing.houseRules, null);
  assert.equal(listing.host.rating, undefined);
});
