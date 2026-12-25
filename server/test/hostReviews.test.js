import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hostReviewEligibilityError,
  validateHostReviewInput,
} from '../src/utils/hostReviews.js';
import { parseCoordinatePair } from '../src/utils/coordinates.js';

const now = new Date('2026-12-25T12:00:00.000Z');
const completedBooking = {
  id: 'booking-1',
  user_id: 'guest-1',
  host_id: 'host-1',
  status: 'confirmed',
  check_out: new Date('2026-12-24T11:00:00.000Z'),
  has_host_review: false,
};

test('host review input validates rating, sub-ratings and comment', () => {
  const ok = validateHostReviewInput({
    bookingId: 'booking-1',
    rating: 5,
    communication: 5,
    hospitality: '4',
    comment: '  Lovely host.  ',
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.value.communication, 5);
  assert.equal(ok.value.hospitality, 4);
  assert.equal(ok.value.accuracy, null);
  assert.equal(ok.value.comment, 'Lovely host.');

  assert.match(validateHostReviewInput({ rating: 5 }).error, /booking/);
  assert.match(validateHostReviewInput({ bookingId: 'b', rating: 0 }).error, /star rating/);
  assert.match(validateHostReviewInput({ bookingId: 'b', rating: 5, accuracy: 9 }).error, /Sub-ratings/);
  assert.match(
    validateHostReviewInput({ bookingId: 'b', rating: 5, comment: 'x'.repeat(2001) }).error,
    /2,000/,
  );
});

test('only the guest of a completed stay can review the host, once', () => {
  assert.equal(hostReviewEligibilityError(completedBooking, 'guest-1', now), null);

  const wrongGuest = hostReviewEligibilityError(completedBooking, 'someone-else', now);
  assert.equal(wrongGuest.status, 403);

  const selfReview = hostReviewEligibilityError(
    { ...completedBooking, user_id: 'host-1' },
    'host-1',
    now,
  );
  assert.equal(selfReview.status, 403);
  assert.match(selfReview.message, /yourself/);

  const duplicate = hostReviewEligibilityError(
    { ...completedBooking, has_host_review: true },
    'guest-1',
    now,
  );
  assert.equal(duplicate.status, 409);

  const future = hostReviewEligibilityError(
    { ...completedBooking, check_out: new Date('2026-12-27T11:00:00.000Z') },
    'guest-1',
    now,
  );
  assert.equal(future.status, 403);
  assert.match(future.message, /after your checkout/);

  const cancelled = hostReviewEligibilityError(
    { ...completedBooking, status: 'cancelled' },
    'guest-1',
    now,
  );
  assert.equal(cancelled.status, 403);
});

test('coordinate pairs are required and range-checked for the map pin', () => {
  assert.deepEqual(parseCoordinatePair('29.2183', '79.513'), { latitude: 29.2183, longitude: 79.513 });
  assert.equal(parseCoordinatePair('', ''), null);
  assert.equal(parseCoordinatePair(undefined, 79.513), null);
  assert.equal(parseCoordinatePair(0, 0), null);
  assert.equal(parseCoordinatePair(129, 79.513), null);
  assert.equal(parseCoordinatePair(29.2183, 'east'), null);
});
