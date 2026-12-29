// Hotel room inventory: a listing may have several identical rooms
// (total_rooms). A night is sold out only when the rooms booked for
// that night reach total_rooms — one booking no longer blocks a
// whole hotel. Entire places keep total_rooms = 1, so their
// behaviour is unchanged.
//
// Bookings here are plain { checkIn, checkOut, roomsBooked } with
// ISO calendar dates ('YYYY-MM-DD', half-open: the checkout night is
// not occupied), matching the Asia/Kolkata dates the API exposes.

const DAY_MS = 86400000;

const toUtcMs = (isoDate) => {
  const [year, month, day] = String(isoDate).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

const toIsoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

// Map of ISO night -> rooms occupied that night.
export const nightlyOccupancy = (bookings = []) => {
  const occupancy = new Map();
  for (const booking of bookings) {
    const rooms = Math.max(1, Math.round(Number(booking.roomsBooked) || 1));
    const start = toUtcMs(booking.checkIn);
    const end = toUtcMs(booking.checkOut);
    for (let night = start; night < end; night += DAY_MS) {
      const key = toIsoDate(night);
      occupancy.set(key, (occupancy.get(key) || 0) + rooms);
    }
  }
  return occupancy;
};

// Highest rooms occupied on any single night of [checkIn, checkOut).
// Per-night (not a sum over the whole range): bookings on different
// nights of a long stay must not stack against each other.
export const maxOccupancy = (bookings, checkIn, checkOut) => {
  const occupancy = nightlyOccupancy(bookings);
  let max = 0;
  for (let night = toUtcMs(checkIn); night < toUtcMs(checkOut); night += DAY_MS) {
    max = Math.max(max, occupancy.get(toIsoDate(night)) || 0);
  }
  return max;
};

export const remainingRooms = (bookings, totalRooms, checkIn, checkOut) => (
  Math.max(0, (Math.max(1, Math.round(Number(totalRooms) || 1)))
    - maxOccupancy(bookings, checkIn, checkOut))
);

// Merged half-open ranges of nights where occupancy >= totalRooms —
// the only nights the calendar greys out.
export const fullyBookedRanges = (bookings, totalRooms) => {
  const total = Math.max(1, Math.round(Number(totalRooms) || 1));
  const fullNights = [...nightlyOccupancy(bookings).entries()]
    .filter(([, rooms]) => rooms >= total)
    .map(([night]) => night)
    .sort();
  const ranges = [];
  for (const night of fullNights) {
    const last = ranges[ranges.length - 1];
    if (last && toUtcMs(last.checkOut) === toUtcMs(night)) {
      last.checkOut = toIsoDate(toUtcMs(night) + DAY_MS);
    } else {
      ranges.push({ checkIn: night, checkOut: toIsoDate(toUtcMs(night) + DAY_MS) });
    }
  }
  return ranges;
};
