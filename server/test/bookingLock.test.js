import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bookingDisplayStatus,
  canCheckIn,
  checkInWindowError,
  findBookingConflict,
  kolkataDate,
  rangesOverlap,
} from '../src/utils/bookingLock.js';

const sarah = {
  id: 'b1', user_id: 'sarah', status: 'confirmed',
  check_in: '2026-12-25T14:00:00+05:30', check_out: '2026-12-27T11:00:00+05:30',
};

test('same dates rebooked by anyone conflict', () => {
  assert.equal(findBookingConflict([sarah], sarah.check_in, sarah.check_out)?.id, 'b1');
});

test('partial overlaps conflict on both sides', () => {
  assert.ok(findBookingConflict([sarah], '2026-12-24T14:00:00+05:30', '2026-12-26T11:00:00+05:30'));
  assert.ok(findBookingConflict([sarah], '2026-12-26T14:00:00+05:30', '2026-12-28T11:00:00+05:30'));
  assert.ok(findBookingConflict([sarah], '2026-12-25T15:00:00+05:30', '2026-12-26T10:00:00+05:30'));
});

test('back-to-back stays are allowed', () => {
  // Next guest checks in on Sarah's checkout day.
  assert.equal(findBookingConflict([sarah], '2026-12-27T14:00:00+05:30', '2026-12-29T11:00:00+05:30'), null);
  // Previous guest checks out on Sarah's check-in day.
  assert.equal(findBookingConflict([sarah], '2026-12-23T14:00:00+05:30', '2026-12-25T11:00:00+05:30'), null);
  assert.equal(rangesOverlap('2026-12-25', '2026-12-27', '2026-12-27', '2026-12-29'), false);
});

test('cancelled bookings never block; checked_in and completed do', () => {
  const cancelled = { ...sarah, status: 'cancelled' };
  assert.equal(findBookingConflict([cancelled], sarah.check_in, sarah.check_out), null);
  for (const status of ['checked_in', 'completed']) {
    assert.ok(findBookingConflict([{ ...sarah, status }], sarah.check_in, sarah.check_out));
  }
});

test('kolkata date rolls over at IST midnight, not UTC', () => {
  assert.equal(kolkataDate(new Date('2026-12-25T18:29:00Z')), '2026-12-25');
  assert.equal(kolkataDate(new Date('2026-12-25T18:31:00Z')), '2026-12-26');
});

test('check-in window: opens on check-in date, closes on checkout date', () => {
  assert.equal(canCheckIn(sarah, '2026-12-24'), false);
  assert.equal(canCheckIn(sarah, '2026-12-25'), true);
  assert.equal(canCheckIn(sarah, '2026-12-26'), true);
  assert.equal(canCheckIn(sarah, '2026-12-27'), false);
  assert.equal(canCheckIn({ ...sarah, status: 'checked_in' }, '2026-12-25'), false);
  assert.equal(canCheckIn({ ...sarah, status: 'cancelled' }, '2026-12-25'), false);
  assert.match(checkInWindowError(sarah, '2026-12-24'), /opens on 2026-12-25/);
  assert.equal(checkInWindowError({ ...sarah, status: 'checked_in' }, '2026-12-25'), null);
});

test('display status derives completed after checkout', () => {
  const during = new Date('2026-12-26T10:00:00+05:30');
  const after = new Date('2026-12-27T12:00:00+05:30');
  assert.equal(bookingDisplayStatus(sarah, during), 'confirmed');
  assert.equal(bookingDisplayStatus({ ...sarah, status: 'checked_in' }, during), 'checked_in');
  assert.equal(bookingDisplayStatus(sarah, after), 'completed');
  assert.equal(bookingDisplayStatus({ ...sarah, status: 'checked_in' }, after), 'completed');
  assert.equal(bookingDisplayStatus({ ...sarah, status: 'cancelled' }, after), 'cancelled');
});

import {
  checkInReminderContent,
  formatCheckInTime,
  isLateCheckIn,
  shouldSendCheckInReminder,
} from '../src/utils/bookingLock.js';
import { readFileSync } from 'node:fs';

test('late check-in: 9:36 PM arrival for a 2 PM check-in is late but allowed', () => {
  const booking = { ...sarah, check_in_time: '14:00' };
  assert.equal(canCheckIn(booking, '2026-12-25'), true);
  assert.equal(isLateCheckIn(booking, new Date('2026-12-25T21:36:00+05:30')), true);
  assert.equal(isLateCheckIn(booking, new Date('2026-12-25T13:30:00+05:30')), false);
  assert.equal(isLateCheckIn(booking, new Date('2026-12-26T09:00:00+05:30')), true);
  assert.equal(formatCheckInTime('14:00'), '2:00 PM');
  assert.equal(formatCheckInTime('2:00 PM'), '2:00 PM');
});

test('check-in reminder: once per booking, only inside the window', () => {
  assert.equal(shouldSendCheckInReminder(sarah, '2026-12-24'), false);
  assert.equal(shouldSendCheckInReminder(sarah, '2026-12-25'), true);
  assert.equal(shouldSendCheckInReminder(sarah, '2026-12-26'), true);
  assert.equal(shouldSendCheckInReminder(sarah, '2026-12-27'), false);
  assert.equal(shouldSendCheckInReminder(
    { ...sarah, checkin_reminder_sent_at: '2026-12-25T09:00:00+05:30' }, '2026-12-25',
  ), false);
  assert.equal(shouldSendCheckInReminder({ ...sarah, status: 'checked_in' }, '2026-12-25'), false);
  const content = checkInReminderContent({ listing_title: 'Ganga Serenity Wellness Hotel' });
  assert.match(content.title, /Check in to Ganga Serenity Wellness Hotel — tap when you arrive/);
});

test('migration drops every legacy status constraint before normalizing', () => {
  const db = readFileSync(new URL('../src/config/db.js', import.meta.url), 'utf8');
  const dropAt = db.indexOf("pg_get_constraintdef(oid) ILIKE '%status%'");
  const normalizeAt = db.indexOf('UPDATE bookings SET status = CASE');
  const addAt = db.indexOf('ADD CONSTRAINT bookings_status_check');
  assert.ok(dropAt > -1 && normalizeAt > dropAt && addAt > normalizeAt);
  assert.match(db, /CHECK \(status IN \('confirmed', 'checked_in', 'cancelled', 'completed'\)\)/);
  assert.match(db, /ADD COLUMN IF NOT EXISTS checked_in_at/);
  assert.match(db, /ADD COLUMN IF NOT EXISTS checkin_reminder_sent_at/);
});
