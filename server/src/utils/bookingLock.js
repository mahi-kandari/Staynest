// Booking locking + check-in rules, pure and testable.
//
// A stay occupies the half-open range [check_in, check_out): the
// checkout morning is free for the next guest, so back-to-back
// bookings (one guest's checkout = the next guest's check-in) never
// conflict. Only live bookings block dates; a cancelled booking frees
// its nights immediately.

export const BLOCKING_BOOKING_STATUSES = ['confirmed', 'checked_in', 'completed'];

export const BOOKING_CONFLICT_MESSAGE = 'Those dates are already booked for this stay.';

const toTime = (value) => {
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
};

// Half-open overlap: existing.check_in < new.check_out AND
// existing.check_out > new.check_in. Touching endpoints do not overlap.
export const rangesOverlap = (aCheckIn, aCheckOut, bCheckIn, bCheckOut) => {
  const aIn = toTime(aCheckIn);
  const aOut = toTime(aCheckOut);
  const bIn = toTime(bCheckIn);
  const bOut = toTime(bCheckOut);
  if ([aIn, aOut, bIn, bOut].some((time) => time === null)) return false;
  return aIn < bOut && aOut > bIn;
};

export const isBlockingStatus = (status) => BLOCKING_BOOKING_STATUSES.includes(status);

// First existing booking (any guest, including the same guest) whose
// nights collide with the requested range. Cancelled bookings ignored.
export const findBookingConflict = (bookings = [], checkIn, checkOut) => (
  bookings.find((booking) => (
    isBlockingStatus(booking?.status)
    && rangesOverlap(
      booking.check_in ?? booking.checkIn,
      booking.check_out ?? booking.checkOut,
      checkIn,
      checkOut,
    )
  )) || null
);

// Calendar date (YYYY-MM-DD) in Asia/Kolkata for a moment or a stored
// timestamp, so "today" matches the guest's/host's day in India even
// when the server runs in UTC.
export const kolkataDate = (value = new Date()) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const todayInKolkata = (now = new Date()) => kolkataDate(now);

// Check-in opens on the check-in date and closes on the checkout date:
// today >= check_in AND today < check_out, booking still confirmed.
export const canCheckIn = (booking, today = todayInKolkata()) => {
  if (!booking || booking.status !== 'confirmed' || !today) return false;
  const checkInDate = kolkataDate(booking.check_in ?? booking.checkIn);
  const checkOutDate = kolkataDate(booking.check_out ?? booking.checkOut);
  if (!checkInDate || !checkOutDate) return false;
  return today >= checkInDate && today < checkOutDate;
};

export const checkInWindowError = (booking, today = todayInKolkata()) => {
  if (!booking) return 'Booking not found.';
  if (booking.status === 'checked_in') return null; // idempotent
  if (booking.status === 'cancelled') return 'This booking was cancelled.';
  if (booking.status !== 'confirmed') return 'This booking cannot be checked in.';
  const checkInDate = kolkataDate(booking.check_in ?? booking.checkIn);
  const checkOutDate = kolkataDate(booking.check_out ?? booking.checkOut);
  if (today && checkInDate && today < checkInDate) {
    return `Check-in opens on ${checkInDate}.`;
  }
  if (today && checkOutDate && today >= checkOutDate) {
    return 'This stay has already ended.';
  }
  return null;
};

// What the UI should call the booking right now. Stored status stays
// untouched; a confirmed/checked-in stay whose checkout has passed
// reads as completed.
export const bookingDisplayStatus = (booking, now = new Date()) => {
  if (!booking) return null;
  const { status } = booking;
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed') return 'completed';
  const checkOut = toTime(booking.check_out ?? booking.checkOut);
  const nowTime = toTime(now);
  if ((status === 'confirmed' || status === 'checked_in')
    && checkOut !== null && nowTime !== null && checkOut <= nowTime) {
    return 'completed';
  }
  if (status === 'checked_in') return 'checked_in';
  return 'confirmed';
};

// --- Calendar nights (Asia/Kolkata date parts) ----------------------
// Nights are calendar days between the Kolkata check-in and checkout
// dates, never elapsed hours: a 14:00 -> next-day 11:00 stay is one
// night, and a timezone-shifted timestamp cannot add or drop a night.
const datePartMs = (datePart) => {
  if (typeof datePart !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Reject overflow dates such as 2026-02-31.
  const parsed = new Date(ms);
  if (parsed.getUTCFullYear() !== Number(match[1])
    || parsed.getUTCMonth() !== Number(match[2]) - 1
    || parsed.getUTCDate() !== Number(match[3])) return null;
  return ms;
};

export const calendarNights = (checkIn, checkOut) => {
  const inMs = datePartMs(kolkataDate(checkIn));
  const outMs = datePartMs(kolkataDate(checkOut));
  if (inMs === null || outMs === null) return null;
  return Math.round((outMs - inMs) / 86_400_000);
};

export const addCalendarDays = (datePart, days) => {
  const ms = datePartMs(datePart);
  if (ms === null || !Number.isInteger(days)) return null;
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
};

export const addCalendarMonths = (datePart, months) => {
  const ms = datePartMs(datePart);
  if (ms === null || !Number.isInteger(months)) return null;
  const date = new Date(ms);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
};

export const MAX_BOOKING_NIGHTS = 90;
export const BOOKING_HORIZON_MONTHS = 12;

// Validates the stay window against Kolkata "today". Returns
// { nights, checkInDate, checkOutDate } or { error }.
export const validateBookingWindow = (checkIn, checkOut, today = todayInKolkata()) => {
  const checkInDate = kolkataDate(checkIn);
  const checkOutDate = kolkataDate(checkOut);
  const nights = calendarNights(checkIn, checkOut);
  if (!checkInDate || !checkOutDate || nights === null) {
    return { error: 'Please provide valid check-in and check-out dates' };
  }
  if (nights <= 0) return { error: 'Check-out date must be after check-in date' };
  if (checkInDate < today) return { error: 'Check-in date cannot be in the past' };
  if (nights > MAX_BOOKING_NIGHTS) {
    return { error: `Stays are limited to ${MAX_BOOKING_NIGHTS} nights` };
  }
  if (checkInDate > addCalendarMonths(today, BOOKING_HORIZON_MONTHS)) {
    return { error: 'Check-in date must be within the next 12 months' };
  }
  return { nights, checkInDate, checkOutDate };
};

// Notification/display date pinned to Asia/Kolkata so a UTC server
// never prints the previous day for an IST-midnight-adjacent stay.
export const formatKolkataDate = (value) => new Date(value).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});

// --- Cancellation refunds -------------------------------------------
// Pure refund computation from the policy snapshot taken at booking
// time (falling back to the listing's current policy for legacy rows).
// Percentages apply to the booking total. Unpaid bookings refund 0.
// Host/admin/system cancellations always refund in full: the guest
// did not choose to cancel. Guest cancellations follow the policy
// text the guest booked under:
//   standard: full within 48h of booking, else 50% when cancelling
//             at least 5 calendar days before check-in, else 0.
//   flexible: full until 24h before check-in, else total minus the
//             first night.
//   moderate: full at least 5 calendar days before check-in, else 50%.
export const computeCancellationRefund = (booking, {
  now = new Date(),
  cancelledByRole = 'guest',
} = {}) => {
  const total = Number(booking?.total_price ?? booking?.totalPrice) || 0;
  const round = (value) => Math.round(Math.min(total, Math.max(0, value)) * 100) / 100;
  if (!booking || total <= 0) return 0;
  if ((booking.payment_status ?? booking.paymentStatus) !== 'paid') return 0;
  if (cancelledByRole !== 'guest') return round(total);

  const policy = String(
    booking.cancellation_policy ?? booking.cancellationPolicy ?? '',
  ).toLowerCase();
  const nowTime = toTime(now);
  const checkInTime = toTime(booking.check_in ?? booking.checkIn);
  const createdTime = toTime(booking.created_at ?? booking.createdAt);
  const daysBeforeCheckIn = calendarNights(now, booking.check_in ?? booking.checkIn);

  if (policy.includes('flexible')) {
    if (checkInTime !== null && nowTime !== null && checkInTime - nowTime >= 24 * 3_600_000) {
      return round(total);
    }
    const firstNight = Number(booking.nightly_price ?? booking.nightlyPrice) || 0;
    return round(total - firstNight);
  }
  if (policy.includes('moderate')) {
    return round(daysBeforeCheckIn !== null && daysBeforeCheckIn >= 5 ? total : total * 0.5);
  }
  // Standard / default policy.
  if (createdTime !== null && nowTime !== null && nowTime - createdTime <= 48 * 3_600_000) {
    return round(total);
  }
  return round(daysBeforeCheckIn !== null && daysBeforeCheckIn >= 5 ? total * 0.5 : 0);
};


// --- Late check-in + reminders ---------------------------------------
// Check-in time ("14:00" / "2:00 PM") is a guide, not a deadline: a
// guest stuck in traffic may check in any time from the check-in date
// until the checkout date. Late only changes the host message copy.
export const parseCheckInTime = (value) => {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(value.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
};

export const formatCheckInTime = (value) => {
  const minutes = parseCheckInTime(value);
  if (minutes === null) return null;
  const hour24 = Math.floor(minutes / 60);
  const hour = hour24 % 12 || 12;
  return `${hour}:${String(minutes % 60).padStart(2, '0')} ${hour24 >= 12 ? 'PM' : 'AM'}`;
};

export const kolkataTime = (value = new Date()) => new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
}).format(value instanceof Date ? value : new Date(value)).toUpperCase();

const kolkataMinutes = (now) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return get('hour') * 60 + get('minute');
};

export const isLateCheckIn = (booking, now = new Date()) => {
  const today = todayInKolkata(now);
  const checkInDate = kolkataDate(booking?.check_in ?? booking?.checkIn);
  if (!today || !checkInDate) return false;
  if (today > checkInDate) return true;
  const scheduled = parseCheckInTime(
    booking?.check_in_time ?? booking?.checkInTime ?? booking?.listing_check_in_time,
  );
  return scheduled !== null && kolkataMinutes(now) > scheduled;
};

// Once-per-booking reminder: due on/after check-in date, before
// checkout, still confirmed, and not already sent.
export const shouldSendCheckInReminder = (booking, today = todayInKolkata()) => {
  if (!booking || booking.status !== 'confirmed' || !today) return false;
  if (booking.checkin_reminder_sent_at ?? booking.checkinReminderSentAt) return false;
  const checkInDate = kolkataDate(booking.check_in ?? booking.checkIn);
  const checkOutDate = kolkataDate(booking.check_out ?? booking.checkOut);
  return Boolean(checkInDate && checkOutDate && today >= checkInDate && today < checkOutDate);
};

export const checkInReminderContent = (booking) => ({
  type: 'check_in_reminder',
  title: `Check in to ${booking?.listing_title ?? booking?.listing?.title ?? 'your stay'} — tap when you arrive`,
  body: 'Running late? No problem — you can still check in any time until checkout.',
  link: '/dashboard',
});

// --- Pagination ------------------------------------------------------
// Bounded limit/offset for list endpoints: default and hard cap 200.
export const parsePagination = (query = {}, { defaultLimit = 200, maxLimit = 200 } = {}) => {
  const rawLimit = Number(query.limit);
  const rawOffset = Number(query.offset);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0
    ? Math.min(rawLimit, maxLimit)
    : defaultLimit;
  const offset = Number.isInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0;
  return { limit, offset };
};
