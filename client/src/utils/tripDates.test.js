import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTripDates, parseTripGuests, sanitizeTripDates } from './tripDates.js';

// Friday 25 Dec 2026, injected so weekend/year-rollover cases are stable.
const today = new Date(2026, 11, 25);

test('explicit ranges, English and Hinglish', () => {
  assert.deepEqual(parseTripDates('Goa 28 Dec to 2 Jan', today),
    { checkIn: '2026-12-28', checkOut: '2027-01-02' });
  assert.deepEqual(parseTripDates('28 December se 2 January tak Jaipur', today),
    { checkIn: '2026-12-28', checkOut: '2027-01-02' });
  assert.deepEqual(parseTripDates('28/12 to 02/01', today),
    { checkIn: '2026-12-28', checkOut: '2027-01-02' });
});

test('weekend resolves to upcoming Saturday-Sunday', () => {
  assert.deepEqual(parseTripDates('beach stay next weekend under 3000', today),
    { checkIn: '2026-12-26', checkOut: '2026-12-27' });
  assert.deepEqual(parseTripDates('this weekend', today),
    { checkIn: '2026-12-26', checkOut: '2026-12-27' });
});

test('no exact dates are never guessed', () => {
  assert.deepEqual(parseTripDates('3 nights in January', today),
    { checkIn: null, checkOut: null });
  assert.deepEqual(
    parseTripDates('A beach stay with friends, pool if possible, late checkout would be great under 30000 with my dog', today),
    { checkIn: null, checkOut: null },
  );
});

test('explicit start plus nights gives checkout; lone date does not', () => {
  assert.deepEqual(parseTripDates('28 Dec for 3 nights', today),
    { checkIn: '2026-12-28', checkOut: '2026-12-31' });
  assert.deepEqual(parseTripDates('arriving 28 Dec', today),
    { checkIn: '2026-12-28', checkOut: null });
});

test('past month-day rolls the year forward', () => {
  assert.deepEqual(parseTripDates('10 Dec to 12 Dec', today),
    { checkIn: '2027-12-10', checkOut: '2027-12-12' });
});

test('guest counts: explicit only', () => {
  assert.equal(parseTripGuests('4 of us'), 4);
  assert.equal(parseTripGuests('hum 4 log ja rahe hain'), 4);
  assert.equal(parseTripGuests('2 adults 1 child'), 3);
  assert.equal(parseTripGuests('two adults and two kids'), 4);
  assert.equal(parseTripGuests('beach stay with friends'), null);
});

test('model dates are sanitized', () => {
  assert.deepEqual(sanitizeTripDates('2026-12-28', '2027-01-02', today),
    { checkIn: '2026-12-28', checkOut: '2027-01-02' });
  assert.deepEqual(sanitizeTripDates('2026-12-20', '2026-12-22', today),
    { checkIn: null, checkOut: null });
  assert.deepEqual(sanitizeTripDates('2026-12-28', '2026-12-28', today),
    { checkIn: '2026-12-28', checkOut: null });
  assert.deepEqual(sanitizeTripDates('soon', null, today),
    { checkIn: null, checkOut: null });
});
