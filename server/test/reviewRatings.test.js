import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListingReviewStatsQuery,
  buildReviewStats,
  numericSql,
  summarizeReviewRatings,
  validateCategoryRatings,
} from '../src/utils/reviewRatings.js';
import { serializeReview } from '../src/utils/serializers.js';

test('category ratings are optional and blanks stay null', () => {
  const { error, value } = validateCategoryRatings({ cleanliness: '5', valueRating: '' });
  assert.equal(error, null);
  assert.deepEqual(value, {
    cleanliness: 5,
    accuracy: null,
    checkin: null,
    communication: null,
    location: null,
    value: null,
  });
});

test('category ratings reject out-of-range and fractional values', () => {
  assert.match(validateCategoryRatings({ accuracy: 6 }).error, /Accuracy/);
  assert.match(validateCategoryRatings({ checkin: 4.5 }).error, /Check-in/);
  assert.match(validateCategoryRatings({ value_rating: 'nope' }).error, /Value/);
});

test('distribution buckets rounded ratings with shares', () => {
  const stats = summarizeReviewRatings([
    { rating: 5 }, { rating: 5 }, { rating: 4 }, { rating: 2 }, { rating: 1 },
  ]);
  assert.equal(stats.totalCount, 5);
  assert.equal(stats.averageRating, 3.4);
  assert.deepEqual(
    stats.distribution.map(({ stars, count }) => [stars, count]),
    [[5, 2], [4, 1], [3, 0], [2, 1], [1, 1]],
  );
  assert.equal(stats.distribution[0].share, 0.4);
});

test('category averages use only rated reviews and stay null when unrated', () => {
  const stats = summarizeReviewRatings([
    { rating: 5, cleanliness: 5, value: 4 },
    { rating: 3, cleanliness: 3, value: null },
    { rating: 4, cleanliness: null },
  ]);
  assert.deepEqual(stats.categories.cleanliness, { average: 4, count: 2 });
  assert.deepEqual(stats.categories.value, { average: 4, count: 1 });
  assert.deepEqual(stats.categories.location, { average: null, count: 0 });
  assert.equal(stats.hasCategoryRatings, true);
});

test('aggregate rows with no category data report no category ratings', () => {
  const stats = buildReviewStats({
    total_count: 2,
    average_rating: '4.50',
    rating_5_count: 1,
    rating_4_count: 1,
  });
  assert.equal(stats.averageRating, 4.5);
  assert.equal(stats.hasCategoryRatings, false);
  assert.equal(stats.categories.communication.average, null);
});

test('serializer exposes category ratings and guest joined date', () => {
  const review = serializeReview({
    id: 'r1',
    rating: '5',
    cleanliness: '5',
    accuracy: null,
    checkin: '4',
    communication: '5',
    location: '5',
    value_rating: '4',
    comment: 'Great',
    photos: [],
    is_sample: false,
    guest_name: 'Kir',
    guest_created_at: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(review.cleanliness, 5);
  assert.equal(review.accuracy, null);
  assert.equal(review.value, 4);
  assert.equal(review.guest.createdAt, '2026-01-01T00:00:00.000Z');
});

test('stats query separates distribution counts from category aggregates', () => {
  const sql = buildListingReviewStatsQuery();
  // Regression: rating_1_count ran straight into AVG(cleanliness)
  // with no comma, 500ing every reviews request with a syntax error.
  assert.match(sql, /rating_1_count,\s+AVG\(/);
  assert.doesNotMatch(sql, /rating_1_count\s+AVG\(/);
  for (const column of ['cleanliness', 'accuracy', 'checkin', 'communication', 'location', 'value_rating']) {
    assert.match(sql, new RegExp(`AS ${column}_average`));
    assert.match(sql, new RegExp(`AS ${column}_count`));
  }
});

test('stats query casts ratings safely for legacy TEXT columns', () => {
  const sql = buildListingReviewStatsQuery();
  assert.doesNotMatch(sql, /AVG\(rating\)|ROUND\(rating\)/);
  assert.match(sql, /NULLIF\(BTRIM\(rating::text\), ''\)::numeric/);
  assert.match(numericSql('r.rating'), /BTRIM\(r\.rating::text\)/);
});

test('JS fallback summary handles string and junk ratings', () => {
  const stats = summarizeReviewRatings([
    { rating: '5', cleanliness: '5', value_rating: '4' },
    { rating: '3', cleanliness: '', value_rating: null },
    { rating: '', cleanliness: 'nope' },
    { rating: null },
  ]);
  assert.equal(stats.totalCount, 4);
  assert.equal(stats.averageRating, 4);
  assert.deepEqual(
    stats.distribution.map(({ stars, count }) => [stars, count]),
    [[5, 1], [4, 0], [3, 1], [2, 0], [1, 0]],
  );
  assert.deepEqual(stats.categories.cleanliness, { average: 5, count: 1 });
  assert.deepEqual(stats.categories.value, { average: 4, count: 1 });
});
