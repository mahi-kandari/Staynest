// Client mirror of the server booking-lock rules (server stays the
// source of truth; this only drives calendar greying and pills).
// A stay occupies [checkIn, checkOut): checkout day is free again.

export const BOOKING_CONFLICT_MESSAGE = 'Those dates are already booked for this stay.';

const dateOnly = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const todayInKolkata = (now = new Date()) => dateOnly(now);

// Booked ranges arrive as [{ checkIn, checkOut }] date strings.
export const normaliseBookedRanges = (ranges) => (Array.isArray(ranges) ? ranges : [])
  .map((range) => ({
    checkIn: dateOnly(range?.checkIn ?? range?.check_in),
    checkOut: dateOnly(range?.checkOut ?? range?.check_out),
  }))
  .filter((range) => range.checkIn && range.checkOut && range.checkOut > range.checkIn);

// Is this calendar date an occupied night?
export const isBookedNight = (date, bookedRanges = []) => (
  bookedRanges.some((range) => date >= range.checkIn && date < range.checkOut)
);

// Would [checkIn, checkOut) collide with any booked range?
// Back-to-back (checkOut = next checkIn) is allowed.
export const rangeCrossesBooked = (checkIn, checkOut, bookedRanges = []) => {
  if (!checkIn || !checkOut || checkOut <= checkIn) return false;
  return bookedRanges.some((range) => checkIn < range.checkOut && checkOut > range.checkIn);
};

export const bookingDisplayStatus = (booking, now = new Date()) => {
  if (!booking) return null;
  if (booking.displayStatus) return booking.displayStatus;
  const { status } = booking;
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed' || booking.isCompleted) return 'completed';
  const checkOut = new Date(booking.checkOut).getTime();
  if ((status === 'confirmed' || status === 'checked_in')
    && Number.isFinite(checkOut) && checkOut <= now.getTime()) {
    return 'completed';
  }
  return status === 'checked_in' ? 'checked_in' : 'confirmed';
};

export const canCheckIn = (booking, today = todayInKolkata()) => {
  if (!booking || booking.status !== 'confirmed') return false;
  const checkInDate = dateOnly(booking.checkIn);
  const checkOutDate = dateOnly(booking.checkOut);
  return Boolean(checkInDate && checkOutDate && today >= checkInDate && today < checkOutDate);
};

export const STATUS_PILLS = {
  confirmed: { label: 'Upcoming', className: 'bg-emerald-100 text-emerald-800' },
  checked_in: { label: 'Checked in', className: 'bg-rose-100 text-rose-800' },
  completed: { label: 'Completed', className: 'bg-sky-100 text-sky-800' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-200 text-slate-700' },
};
