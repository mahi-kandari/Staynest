import { isReviewBookingEligible } from './reviewEligibility.js';
import { sanitiseBrandText } from './brandText.js';

// Reviewing the host is separate from reviewing the stay: one host
// review per completed booking, written by the guest who stayed.
// Sub-ratings (communication / hospitality / accuracy) are optional.

const isStarRating = (value) => Number.isInteger(value) && value >= 1 && value <= 5;

export const validateHostReviewInput = (body = {}) => {
  const bookingId = typeof body.bookingId === 'string' ? body.bookingId.trim() : '';
  const rating = Number(body.rating);
  const comment = typeof body.comment === 'string' ? sanitiseBrandText(body.comment.trim()) : '';
  const subRating = (value) => {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    return isStarRating(number) ? number : undefined;
  };
  const communication = subRating(body.communication);
  const hospitality = subRating(body.hospitality);
  const accuracy = subRating(body.accuracy);

  if (!bookingId) return { error: 'Select the completed booking you are reviewing.' };
  if (!isStarRating(rating)) return { error: 'Choose a star rating for your host from 1 to 5.' };
  if ([communication, hospitality, accuracy].includes(undefined)) {
    return { error: 'Sub-ratings must be between 1 and 5 stars.' };
  }
  if (comment.length > 2000) return { error: 'Review text must be 2,000 characters or fewer.' };
  return {
    value: { bookingId, rating, communication, hospitality, accuracy, comment },
  };
};

// booking: row joined with its listing's host_id, plus
// has_host_review. Returns an Error with .status, or null.
export const hostReviewEligibilityError = (booking, guestId, now = new Date()) => {
  const fail = (message, status) => {
    const error = new Error(message);
    error.status = status;
    return error;
  };
  if (!booking || booking.user_id !== guestId) {
    return fail('Only the guest who booked this stay can review the host.', 403);
  }
  if (booking.host_id === guestId) {
    return fail('You cannot review yourself as host.', 403);
  }
  if (booking.has_host_review) {
    return fail('You have already reviewed your host for this booking.', 409);
  }
  if (!isReviewBookingEligible(booking, now)) {
    return fail(
      booking.status === 'cancelled'
        ? 'Cancelled bookings cannot be reviewed.'
        : 'You can review your host after your checkout date.',
      403,
    );
  }
  return null;
};
