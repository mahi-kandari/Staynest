import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeReview } from '../src/utils/serializers.js';

test('marks fictional seeded reviews as samples and preserves empty photos', () => {
  const review = serializeReview({
    id: 'sample-review',
    rating: 4,
    comment: 'A pleasant demo stay.',
    photos: [],
    is_sample: true,
    guest_name: 'Ananya Rao',
  });

  assert.equal(review.isSample, true);
  assert.deepEqual(review.photos, []);
});
