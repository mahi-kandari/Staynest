import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCheckIn,
  isBookedNight,
  normaliseBookedRanges,
  rangeCrossesBooked,
} from './bookingStatus.js';

const booked = normaliseBookedRanges([{ checkIn: '2026-12-25', checkOut: '2026-12-27' }]);

test('booked nights are greyed, checkout day is free', () => {
  assert.equal(isBookedNight('2026-12-25', booked), true);
  assert.equal(isBookedNight('2026-12-26', booked), true);
  assert.equal(isBookedNight('2026-12-27', booked), false);
  assert.equal(isBookedNight('2026-12-24', booked), false);
});

test('ranges crossing booked nights are blocked, back-to-back allowed', () => {
  assert.equal(rangeCrossesBooked('2026-12-25', '2026-12-27', booked), true);
  assert.equal(rangeCrossesBooked('2026-12-24', '2026-12-28', booked), true);
  assert.equal(rangeCrossesBooked('2026-12-27', '2026-12-29', booked), false);
  assert.equal(rangeCrossesBooked('2026-12-23', '2026-12-25', booked), false);
});

test('check-in button window matches server rule', () => {
  const booking = { status: 'confirmed', checkIn: '2026-12-25T14:00:00+05:30', checkOut: '2026-12-27T11:00:00+05:30' };
  assert.equal(canCheckIn(booking, '2026-12-24'), false);
  assert.equal(canCheckIn(booking, '2026-12-25'), true);
  assert.equal(canCheckIn(booking, '2026-12-27'), false);
});
