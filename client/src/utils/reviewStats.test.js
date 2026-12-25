import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normaliseReviewStats,
  normaliseReviewsPayload,
  normaliseSummary,
} from './reviewStats.js';

test('undefined stats fall back to values derived from reviews', () => {
  const stats = normaliseReviewStats(undefined, [{ rating: 5 }, { rating: 3 }]);
  assert.equal(stats.averageRating, 4);
  assert.deepEqual(
    stats.distribution.map(({ stars, count }) => [stars, count]),
    [[5, 1], [4, 0], [3, 1], [2, 0], [1, 0]],
  );
  assert.deepEqual(stats.categories, {});
});

test('partial stats with numeric strings are coerced safely', () => {
  const stats = normaliseReviewStats({
    averageRating: '4.26',
    distribution: [{ stars: '5', count: '2', share: '0.5' }, null, { stars: 1 }],
    categories: {
      cleanliness: { average: '4.8', count: '3' },
      value: { average: null },
      broken: 'nope',
    },
  }, []);
  assert.equal(stats.averageRating, 4.3);
  assert.equal(stats.distribution[0].count, 2);
  assert.equal(stats.distribution[0].share, 0.5);
  assert.equal(stats.distribution[4].share, 0);
  assert.equal(stats.categories.cleanliness.average, 4.8);
  assert.equal(stats.categories.value.average, null);
  assert.equal(stats.categories.broken.average, null);
});

test('old-server payload without stats or guest objects never throws', () => {
  const payload = normaliseReviewsPayload({
    success: true,
    data: { reviews: [{ rating: '5', comment: 'Great' }, null, { guest: null }] },
  });
  assert.equal(payload.reviews.length, 2);
  assert.equal(payload.totalCount, 2);
  assert.equal(payload.reviews[0].guest.name, 'Guest');
  assert.deepEqual(payload.reviews[0].photos, []);
  assert.equal(normaliseReviewsPayload(undefined).reviews.length, 0);
  assert.equal(normaliseReviewsPayload({ data: null }).stats.averageRating, null);
});

test('malformed summary payloads normalise to null or clean lists', () => {
  assert.equal(normaliseSummary(undefined), null);
  assert.equal(normaliseSummary({ data: { available: false } }), null);
  const summary = normaliseSummary({
    data: {
      available: true,
      verdict: 42,
      loved: [{ topic: 'Cleanliness', quote: 'Spotless' }, null],
      topics: [{ name: 'Host', mentions: [{ quote: 'Kind' }, null] }, null],
    },
  });
  assert.equal(summary.verdict, '');
  assert.equal(summary.loved.length, 1);
  assert.equal(summary.topics[0].mentions[0].sentiment, 'positive');
});
