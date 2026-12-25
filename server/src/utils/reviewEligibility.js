const REVIEWABLE_BOOKING_STATUSES = new Set(['confirmed', 'checked_in', 'completed']);

export const isReviewBookingEligible = (booking, now = new Date()) => {
  if (!booking || !REVIEWABLE_BOOKING_STATUSES.has(booking.status)) return false;
  const checkOut = new Date(booking.check_out ?? booking.checkOut);
  return Number.isFinite(checkOut.getTime()) && checkOut <= now;
};
