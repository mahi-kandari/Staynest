import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarNights,
  computeCancellationRefund,
  formatKolkataDate,
  parsePagination,
  validateBookingWindow,
} from '../src/utils/bookingLock.js';
import { validateListingInput } from '../src/utils/listingValidation.js';

// --- Calendar nights / booking window -------------------------------

test('nights are Kolkata calendar days, not elapsed hours', () => {
  // 14:00 -> next-day 11:00 is one night despite being 21 hours.
  assert.equal(
    calendarNights('2026-12-25T14:00:00+05:30', '2026-12-26T11:00:00+05:30'),
    1,
  );
  // Same instant expressed in UTC keeps the Kolkata date parts.
  assert.equal(
    calendarNights('2026-12-25T08:30:00Z', '2026-12-27T05:30:00Z'),
    2,
  );
  // Late-night IST check-in does not roll to the next UTC day.
  assert.equal(
    calendarNights('2026-12-25T23:30:00+05:30', '2026-12-27T11:00:00+05:30'),
    2,
  );
  assert.equal(calendarNights('2026-12-27', '2026-12-25'), -2);
  assert.equal(calendarNights('not-a-date', '2026-12-25'), null);
});

test('booking window rejects same-day, past, overlong and far-future stays', () => {
  const today = '2026-12-25';
  assert.deepEqual(
    validateBookingWindow('2026-12-28T14:00:00+05:30', '2026-12-30T11:00:00+05:30', today),
    { nights: 2, checkInDate: '2026-12-28', checkOutDate: '2026-12-30' },
  );
  assert.match(
    validateBookingWindow('2026-12-28', '2026-12-28', today).error,
    /after check-in/,
  );
  assert.match(
    validateBookingWindow('2026-12-24', '2026-12-26', today).error,
    /in the past/,
  );
  // 91 nights.
  assert.match(
    validateBookingWindow('2027-01-01', '2027-04-02', today).error,
    /90 nights/,
  );
  // Exactly 90 nights is allowed.
  assert.equal(validateBookingWindow('2027-01-01', '2027-04-01', today).nights, 90);
  // Beyond the 12-month horizon.
  assert.match(
    validateBookingWindow('2027-12-26', '2027-12-28', today).error,
    /12 months/,
  );
  assert.equal(validateBookingWindow('2027-12-25', '2027-12-27', today).nights, 2);
});

test('notification dates are formatted in Asia/Kolkata', () => {
  // 19:00 UTC on 25 Dec is already 26 Dec in Kolkata.
  assert.equal(formatKolkataDate('2026-12-25T19:00:00Z'), '26 Dec 2026');
  assert.equal(formatKolkataDate('2026-12-25T10:00:00Z'), '25 Dec 2026');
});

test('pagination defaults and caps at 200', () => {
  assert.deepEqual(parsePagination({}), { limit: 200, offset: 0 });
  assert.deepEqual(parsePagination({ limit: '50', offset: '100' }), { limit: 50, offset: 100 });
  assert.deepEqual(parsePagination({ limit: '9999', offset: '-5' }), { limit: 200, offset: 0 });
  assert.deepEqual(parsePagination({ limit: 'abc', offset: 'x' }), { limit: 200, offset: 0 });
});

// --- Cancellation refunds -------------------------------------------

const paidBooking = {
  total_price: 10000,
  nightly_price: 4000,
  payment_status: 'paid',
  created_at: '2026-12-01T10:00:00+05:30',
  check_in: '2026-12-20T14:00:00+05:30',
  cancellation_policy:
    'Free cancellation for 48 hours after booking; 50% refund up to 5 days before check-in.',
};

test('unpaid bookings refund zero; host/admin cancels refund in full', () => {
  const now = new Date('2026-12-19T10:00:00+05:30');
  assert.equal(
    computeCancellationRefund({ ...paidBooking, payment_status: 'pending' }, { now }),
    0,
  );
  assert.equal(
    computeCancellationRefund(paidBooking, { now, cancelledByRole: 'host' }),
    10000,
  );
  assert.equal(
    computeCancellationRefund(paidBooking, { now, cancelledByRole: 'admin' }),
    10000,
  );
});

test('standard policy: 48h free, then 50% until 5 days before, then zero', () => {
  // Within 48 hours of booking.
  assert.equal(
    computeCancellationRefund(paidBooking, { now: new Date('2026-12-02T10:00:00+05:30') }),
    10000,
  );
  // After 48h, 6 calendar days before check-in.
  assert.equal(
    computeCancellationRefund(paidBooking, { now: new Date('2026-12-14T10:00:00+05:30') }),
    5000,
  );
  // Exactly 5 days before still gets 50%.
  assert.equal(
    computeCancellationRefund(paidBooking, { now: new Date('2026-12-15T10:00:00+05:30') }),
    5000,
  );
  // Inside 5 days: no refund.
  assert.equal(
    computeCancellationRefund(paidBooking, { now: new Date('2026-12-18T10:00:00+05:30') }),
    0,
  );
});

test('flexible policy: full until 24h before, then first night kept', () => {
  const flexible = {
    ...paidBooking,
    cancellation_policy:
      'Flexible: full refund up to 24 hours before check-in; after that, the first night is non-refundable.',
  };
  assert.equal(
    computeCancellationRefund(flexible, { now: new Date('2026-12-19T13:00:00+05:30') }),
    10000,
  );
  assert.equal(
    computeCancellationRefund(flexible, { now: new Date('2026-12-20T10:00:00+05:30') }),
    6000,
  );
});

test('moderate policy: full until 5 days before, then 50%', () => {
  const moderate = {
    ...paidBooking,
    cancellation_policy:
      'Moderate: full refund up to 5 days before check-in; 50% refund after that until check-in day.',
  };
  assert.equal(
    computeCancellationRefund(moderate, { now: new Date('2026-12-14T10:00:00+05:30') }),
    10000,
  );
  assert.equal(
    computeCancellationRefund(moderate, { now: new Date('2026-12-18T10:00:00+05:30') }),
    5000,
  );
});

// --- Listing validation ---------------------------------------------

const validListing = {
  title: 'Sunny beach house near Candolim',
  description: 'A bright two-bedroom home a short walk from the beach.',
  city: 'Candolim',
  state: 'Goa',
  country: 'India',
  price: '4500',
  guests: '4',
  bedrooms: 2,
  beds: 3,
  bathrooms: 1.5,
  checkInTime: '14:00',
  checkOutTime: '11:00',
  amenities: ['Wifi', 'Pool'],
};

test('valid listing input is coerced with defaults', () => {
  const { error, value } = validateListingInput(validListing);
  assert.equal(error, undefined);
  assert.equal(value.price, 4500);
  assert.equal(value.guests, 4);
  assert.equal(value.cleaningFee, 200);
  assert.equal(value.serviceFee, 300);
  assert.equal(value.category, 'Trending');
  assert.deepEqual(value.amenities, ['Wifi', 'Pool']);
});

test('listing validation rejects out-of-range values with messages', () => {
  const cases = [
    [{ price: 99 }, /Price per night/],
    [{ price: 1_000_001 }, /Price per night/],
    [{ price: 'abc' }, /Price per night/],
    [{ cleaningFee: -1 }, /Cleaning fee/],
    [{ serviceFee: 100_001 }, /Service fee/],
    [{ guests: 0 }, /Guests/],
    [{ guests: 51 }, /Guests/],
    [{ guests: 2.5 }, /Guests/],
    [{ bedrooms: -1 }, /Bedrooms/],
    [{ beds: 51 }, /Beds/],
    [{ bathrooms: 1.3 }, /Bathrooms/],
    [{ title: 'abc' }, /Title/],
    [{ title: 'x'.repeat(121) }, /Title/],
    [{ description: 'x'.repeat(5001) }, /Description/],
    [{ city: '' }, /City/],
    [{ state: '' }, /State/],
    [{ checkInTime: '25:00' }, /Check-in time/],
    [{ checkOutTime: '11am' }, /Check-out time/],
    [{ category: 'x'.repeat(61) }, /Category/],
    [{ amenities: Array.from({ length: 51 }, (_, i) => `Amenity ${i}`) }, /50/],
    [{ amenities: ['Wifi', 42] }, /amenity/i],
    [{ amenities: 'Wifi' }, /list/],
  ];
  for (const [patch, pattern] of cases) {
    const { error } = validateListingInput({ ...validListing, ...patch });
    assert.match(error || '', pattern, JSON.stringify(patch).slice(0, 60));
  }
});

test('partial update validation only checks provided fields', () => {
  assert.equal(validateListingInput({}, { partial: true }).error, undefined);
  assert.equal(
    validateListingInput({ price: 3000, cleaningFee: 0 }, { partial: true }).value.cleaningFee,
    0,
  );
  assert.match(
    validateListingInput({ price: 50 }, { partial: true }).error,
    /Price per night/,
  );
  assert.match(
    validateListingInput({ title: '' }, { partial: true }).error,
    /Title/,
  );
  // Empty category from the host wizard means "leave unchanged".
  const { value } = validateListingInput({ category: '' }, { partial: true });
  assert.equal(value.category, undefined);
});
