import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonArray, serializeListing, serializeReview } from '../src/utils/serializers.js';

// Regression: legacy TEXT columns return amenities/images/photos as
// JSON strings; the API must always emit real arrays.
test('parseJsonArray handles arrays, JSON strings and junk', () => {
  assert.deepEqual(parseJsonArray(['Wifi']), ['Wifi']);
  assert.deepEqual(parseJsonArray('["Wifi","Kitchen"]'), ['Wifi', 'Kitchen']);
  assert.deepEqual(parseJsonArray('Wifi, Kitchen', { commaSplit: true }), ['Wifi', 'Kitchen']);
  assert.deepEqual(parseJsonArray('https://cdn.example.com/w_800,h_600/a.jpg'),
    ['https://cdn.example.com/w_800,h_600/a.jpg']);
  assert.deepEqual(parseJsonArray(null), []);
  assert.deepEqual(parseJsonArray(undefined), []);
  assert.deepEqual(parseJsonArray(42), []);
});

test('serializeListing emits arrays for legacy string columns', () => {
  const listing = serializeListing({
    id: '6b00a3e0780026ac576a705e',
    title: 'Little Riyasat',
    price: '9500',
    amenities: '["Wifi","Pet-friendly"]',
    images: '["https://example.com/1.jpg"]',
    host_id: 'host-1',
  });
  assert.deepEqual(listing.amenities, ['Wifi', 'Pet-friendly']);
  assert.deepEqual(listing.images, ['https://example.com/1.jpg']);
  const review = serializeReview({ id: 'r1', rating: 5, photos: '["https://example.com/p.jpg"]' });
  assert.deepEqual(review.photos, ['https://example.com/p.jpg']);
});
