import test from 'node:test';
import assert from 'node:assert/strict';
import { isReviewBookingEligible } from '../src/utils/reviewEligibility.js';

const now = new Date('2026-12-23T12:00:00.000Z');

test('allows a confirmed stay to be reviewed at or after checkout', () => {
  assert.equal(isReviewBookingEligible({
    status: 'confirmed',
    check_out: new Date('2026-12-23T12:00:00.000Z'),
  }, now), true);

  assert.equal(isReviewBookingEligible({
    status: 'completed',
    check_out: new Date('2026-12-22T12:00:00.000Z'),
  }, now), true);
});

test('does not allow reviews for cancelled, future, or invalid bookings', () => {
  assert.equal(isReviewBookingEligible({
    status: 'cancelled',
    check_out: new Date('2026-12-22T12:00:00.000Z'),
  }, now), false);

  assert.equal(isReviewBookingEligible({
    status: 'confirmed',
    check_out: new Date('2026-12-23T12:00:01.000Z'),
  }, now), false);

  assert.equal(isReviewBookingEligible({
    status: 'confirmed',
    check_out: 'not-a-date',
  }, now), false);
});