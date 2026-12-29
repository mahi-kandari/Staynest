import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fullyBookedRanges,
  maxOccupancy,
  remainingRooms,
} from '../src/utils/roomInventory.js';

const booking = (checkIn, checkOut, roomsBooked = 1) => ({ checkIn, checkOut, roomsBooked });

test('entire place (1 room): any overlapping booking sells out', () => {
  const bookings = [booking('2027-01-10', '2027-01-12')];
  assert.equal(remainingRooms(bookings, 1, '2027-01-11', '2027-01-13'), 0);
  assert.equal(remainingRooms(bookings, 1, '2027-01-12', '2027-01-13'), 1);
});

test('hotel: rooms remain until every room is booked', () => {
  const bookings = [
    booking('2027-01-10', '2027-01-12', 2),
    booking('2027-01-11', '2027-01-13', 1),
  ];
  // 3 rooms, tightest night (11th) has 3 occupied.
  assert.equal(remainingRooms(bookings, 3, '2027-01-10', '2027-01-13'), 0);
  assert.equal(remainingRooms(bookings, 3, '2027-01-10', '2027-01-11'), 1);
  assert.equal(remainingRooms(bookings, 4, '2027-01-10', '2027-01-13'), 1);
});

test('bookings on different nights do not stack', () => {
  const bookings = [
    booking('2027-01-10', '2027-01-11', 2),
    booking('2027-01-12', '2027-01-13', 2),
  ];
  assert.equal(maxOccupancy(bookings, '2027-01-10', '2027-01-13'), 2);
  assert.equal(remainingRooms(bookings, 3, '2027-01-10', '2027-01-13'), 1);
});

test('fully booked ranges merge consecutive sold-out nights only', () => {
  const bookings = [
    booking('2027-01-10', '2027-01-13', 2),
    booking('2027-01-11', '2027-01-12', 1),
    booking('2027-01-15', '2027-01-16', 3),
  ];
  assert.deepEqual(fullyBookedRanges(bookings, 3), [
    { checkIn: '2027-01-11', checkOut: '2027-01-12' },
    { checkIn: '2027-01-15', checkOut: '2027-01-16' },
  ]);
  // Same bookings fully book a 2-room property for 10th-12th nights.
  assert.deepEqual(fullyBookedRanges(bookings, 2), [
    { checkIn: '2027-01-10', checkOut: '2027-01-13' },
    { checkIn: '2027-01-15', checkOut: '2027-01-16' },
  ]);
});
