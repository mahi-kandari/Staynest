import { sanitizeTripDates } from './tripDates.js';

// Unified search context supplied alongside the description (from the
// capsule / understood card). Explicit body params win; anything absent
// falls back to what the text itself stated. Invalid dates are dropped,
// never guessed.
export const resolveTripContext = (body = {}, needs = {}) => {
  const place = typeof body.place === 'string' && body.place.trim()
    ? body.place.trim().slice(0, 100)
    : (typeof body.location === 'string' && body.location.trim()
      ? body.location.trim().slice(0, 100)
      : needs.location || null);
  const guestsValue = Number(body.guests ?? body.guestCount);
  const guests = Number.isFinite(guestsValue) && guestsValue > 0
    ? Math.min(20, Math.round(guestsValue))
    : (needs.guestCount || null);
  const bodyDates = sanitizeTripDates(body.checkIn, body.checkOut);
  const dates = bodyDates.checkIn
    ? bodyDates
    : sanitizeTripDates(needs.checkIn, needs.checkOut);
  return { place, guests, checkIn: dates.checkIn, checkOut: dates.checkOut };
};

// SQL for the context filters. Availability reuses the same confirmed-
// booking overlap rule as GET /listings.
export const buildContextQuery = ({ place, guests, checkIn, checkOut }) => {
  const conditions = [];
  const values = [];
  const addValue = (value) => {
    values.push(value);
    return `$${values.length}`;
  };
  if (place) {
    const parameter = addValue(`%${place}%`);
    conditions.push(`(l.title ILIKE ${parameter} OR l.city ILIKE ${parameter}
      OR l.state ILIKE ${parameter} OR l.country ILIKE ${parameter}
      OR l.address ILIKE ${parameter} OR l.description ILIKE ${parameter})`);
  }
  if (guests) conditions.push(`l.guests >= ${addValue(guests)}`);
  if (checkIn && checkOut) {
    // Fully-booked nights only: hotels with a free room stay visible.
    const outParam = addValue(new Date(checkOut));
    const inParam = addValue(new Date(checkIn));
    conditions.push(`NOT EXISTS (
      SELECT 1
      FROM generate_series(
        date_trunc('day', ${inParam}::timestamptz),
        date_trunc('day', ${outParam}::timestamptz) - INTERVAL '1 day',
        INTERVAL '1 day'
      ) AS night
      WHERE (
        SELECT COALESCE(SUM(b.rooms_booked), 0) FROM bookings b
        WHERE b.listing_id = l.id
          AND b.status IN ('confirmed', 'checked_in', 'completed')
          AND b.check_in < night + INTERVAL '1 day'
          AND b.check_out > night
      ) >= l.total_rooms
    )`);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', values };
};

