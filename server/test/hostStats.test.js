import test from 'node:test';
import assert from 'node:assert/strict';
import { HOST_STATS_COLUMNS, hostStatsJoins, selectHostStats } from '../src/utils/hostStats.js';
import { serializeListing } from '../src/utils/serializers.js';

test('host stats fall back to stay reviews when host has no host reviews', () => {
  // Regression: Coconut Grove has 4 stay reviews and 0 host reviews.
  // COUNT() returns 0 (not NULL), so a COALESCE picked 0 and the host
  // section showed "0 stay reviews" with no rating.
  assert.deepEqual(
    selectHostStats({
      hostReviewCount: '0', hostRating: null, stayReviewCount: '4', stayRating: '4.75',
    }),
    { reviewsCount: 4, rating: 4.75, ratingSource: 'listing' },
  );
});

test('host stats prefer host reviews once the host has any', () => {
  assert.deepEqual(
    selectHostStats({
      hostReviewCount: 2, hostRating: '4.5', stayReviewCount: 9, stayRating: '3.9',
    }),
    { reviewsCount: 2, rating: 4.5, ratingSource: 'host' },
  );
});

test('host stats are zero with no rating when there are no reviews at all', () => {
  assert.deepEqual(
    selectHostStats({
      hostReviewCount: 0, hostRating: null, stayReviewCount: 0, stayRating: null,
    }),
    { reviewsCount: 0, rating: null, ratingSource: 'listing' },
  );
  assert.deepEqual(
    selectHostStats(),
    { reviewsCount: 0, rating: null, ratingSource: 'listing' },
  );
});

test('host stats SQL branches on count, never COALESCEs the counts', () => {
  assert.match(HOST_STATS_COLUMNS, /CASE WHEN host_review_stats\.reviews_count > 0/);
  assert.doesNotMatch(HOST_STATS_COLUMNS, /COALESCE\(\s*host_review_stats/);
  assert.match(hostStatsJoins(), /hl\.host_id = l\.host_id/);
  assert.match(hostStatsJoins('b.host_id'), /hr\.host_id = b\.host_id/);
});

test('serializer recomputes host stats from raw counts as a safety net', () => {
  const listing = serializeListing({
    id: 'l1', title: 'Coconut Grove', description: 'D', category: 'Homestays',
    property_type: 'Homestay', address: '', city: 'Kumarakom', state: 'Kerala',
    country: 'India', price: '3500', cleaning_fee: '0', service_fee: '0',
    check_in_time: '14:00', check_out_time: '11:00', guests: 4, bedrooms: 2,
    beds: 2, bathrooms: '2', amenities: [], images: [], host_id: 'h1',
    rating: '4.75', review_count: 4, host_name: 'Host', host_email: 'h@example.com',
    host_avatar: '', host_verified: false, cancellation_policy: null,
    // Legacy/buggy selected values alongside the raw counts:
    host_reviews_count: '0', host_rating: null, host_rating_source: 'listing',
    host_review_count: '0', host_review_rating: null,
    stay_reviews_count: '4', stay_rating: '4.75',
  });
  assert.equal(listing.host.reviewsCount, 4);
  assert.equal(listing.host.rating, 4.75);
  assert.equal(listing.host.ratingSource, 'listing');
});
