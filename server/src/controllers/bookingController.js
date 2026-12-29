import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { DEFAULT_CANCELLATION_POLICY, serializeBooking } from '../utils/serializers.js';
import { HOST_STATS_COLUMNS, hostStatsJoins } from '../utils/hostStats.js';
import { createNotificationSafe } from '../utils/notifications.js';
import { ensureCheckInReminders } from '../utils/checkInReminders.js';
import { sendServerError } from '../middleware/errorHandler.js';
import { fullyBookedRanges, remainingRooms } from '../utils/roomInventory.js';
import {
  BLOCKING_BOOKING_STATUSES,
  BOOKING_CONFLICT_MESSAGE,
  canCheckIn,
  checkInWindowError,
  computeCancellationRefund,
  formatCheckInTime,
  formatKolkataDate,
  isLateCheckIn,
  kolkataTime,
  kolkataDate,
  parsePagination,
  todayInKolkata,
  validateBookingWindow,
} from '../utils/bookingLock.js';

const formatStayDate = formatKolkataDate;

// Known client errors keep their friendly message; raw DB/internal
// errors (constraint names, SQL) are logged, never sent to the client.
const sendBookingError = (res, error, context) => {
  if (error.status && error.status < 500) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error.code === '23P01') {
    return res.status(409).json({ success: false, message: BOOKING_CONFLICT_MESSAGE });
  }
  return sendServerError(res, error, context);
};

const bookingSelect = `
  SELECT b.*,
    EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review,
    EXISTS (SELECT 1 FROM host_reviews hr WHERE hr.booking_id = b.id) AS has_host_review,
    (b.status = 'completed' OR (b.status = 'checked_in' AND b.check_out <= NOW())) AS is_completed,
    l.id AS listing_id, l.title AS listing_title, l.description AS listing_description,
    l.category AS listing_category, l.property_type AS listing_property_type,
    l.address AS listing_address, l.city AS listing_city, l.state AS listing_state,
    l.country AS listing_country, l.price AS listing_price,
    l.cleaning_fee AS listing_cleaning_fee, l.service_fee AS listing_service_fee,
    l.check_in_time AS listing_check_in_time, l.check_out_time AS listing_check_out_time,
    l.guests AS listing_guests, l.bedrooms AS listing_bedrooms, l.total_rooms AS listing_total_rooms, l.beds AS listing_beds,
    l.bathrooms AS listing_bathrooms, l.amenities AS listing_amenities,
    l.images AS listing_images, l.host_id AS listing_host_id,
    l.rating AS listing_rating, l.review_count AS listing_review_count,
    l.cancellation_policy AS listing_cancellation_policy,
    l.latitude AS listing_latitude, l.longitude AS listing_longitude,
    l.house_rules AS listing_house_rules, l.deleted_at AS listing_deleted_at,
    h.name AS listing_host_name, h.email AS listing_host_email, h.avatar AS listing_host_avatar, h.host_verified AS listing_host_verified,
    h.created_at AS listing_host_created_at, h.bio AS listing_host_bio,
    u.name AS guest_name, u.email AS guest_email, u.avatar AS guest_avatar,
    ${HOST_STATS_COLUMNS}
  FROM bookings b
  JOIN listings l ON l.id = b.listing_id
  JOIN users h ON h.id = l.host_id
  JOIN users u ON u.id = b.user_id
  ${hostStatsJoins()}
`;

const isValidDate = (date) => date instanceof Date && !Number.isNaN(date.getTime());

export const createBooking = async (req, res) => {
  try {
    const { listingId, checkIn, checkOut, guestsCount, expectedTotal, rooms } = req.body;
    if (!listingId || !checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Please provide listing ID, check-in, and check-out dates' });
    }
    // guestsCount must be an explicit whole number; never silently 1.
    const guestCount = typeof guestsCount === 'boolean' ? NaN : Number(guestsCount);
    if (guestsCount === undefined || guestsCount === null || guestsCount === ''
      || !Number.isInteger(guestCount) || guestCount < 1) {
      return res.status(400).json({ success: false, message: 'Guests must be a whole number of at least 1' });
    }
    // Rooms requested (hotels); omitted means 1, as before.
    const roomsBooked = rooms === undefined || rooms === null || rooms === '' ? 1 : Number(rooms);
    if (!Number.isInteger(roomsBooked) || roomsBooked < 1) {
      return res.status(400).json({ success: false, message: 'Rooms must be a whole number of at least 1' });
    }
    const hasExpectedTotal = expectedTotal !== undefined && expectedTotal !== null && expectedTotal !== '';
    const expectedTotalValue = hasExpectedTotal ? Number(expectedTotal) : null;
    if (hasExpectedTotal && (!Number.isFinite(expectedTotalValue) || expectedTotalValue < 0)) {
      return res.status(400).json({ success: false, message: 'Expected total must be a valid amount' });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (!isValidDate(checkInDate) || !isValidDate(checkOutDate)) {
      return res.status(400).json({ success: false, message: 'Please provide valid check-in and check-out dates' });
    }
    // Calendar-day nights in Asia/Kolkata, max 90, 12-month horizon.
    const windowCheck = validateBookingWindow(checkInDate, checkOutDate);
    if (windowCheck.error) {
      return res.status(400).json({ success: false, message: windowCheck.error });
    }
    const totalNights = windowCheck.nights;

    const booking = await withTransaction(async (client) => {
      // Row-lock the listing for the whole transaction: concurrent
      // booking attempts for the same stay serialise here, so the
      // overlap check below can never race a second insert.
      const { rows: listingRows } = await client.query(
        'SELECT * FROM listings WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [listingId],
      );
      const listing = listingRows[0];
      if (!listing) {
        const error = new Error('Listing not found');
        error.status = 404;
        throw error;
      }
      if (listing.host_id === req.user.id) {
        const error = new Error('You cannot book your own property listing');
        error.status = 400;
        throw error;
      }
      const totalRooms = Math.max(1, Math.round(Number(listing.total_rooms) || 1));
      if (roomsBooked > totalRooms) {
        const error = new Error(totalRooms === 1
          ? 'This is an entire place — only 1 unit can be booked'
          : `This property has ${totalRooms} rooms in total`);
        error.status = 400;
        throw error;
      }
      // Guest capacity scales with rooms booked (each hotel room
      // sleeps listing.guests; entire places have total_rooms = 1).
      if (guestCount > listing.guests * roomsBooked) {
        const error = new Error(`This listing accommodates up to ${listing.guests * roomsBooked} guests`);
        error.status = 400;
        throw error;
      }
      // Per-night room occupancy against every live booking —
      // including the same guest rebooking their own dates.
      // Back-to-back stays (checkout day = next check-in day) do not
      // conflict, and a hotel stays bookable while any room is free
      // on every night of the range.
      const { rows: overlapping } = await client.query(
        `SELECT check_in, check_out, rooms_booked FROM bookings
         WHERE listing_id = $1 AND status = ANY($4)
           AND check_in < $3 AND check_out > $2`,
        [listingId, checkInDate, checkOutDate, BLOCKING_BOOKING_STATUSES]
      );
      const remaining = remainingRooms(
        overlapping.map((row) => ({
          checkIn: kolkataDate(row.check_in),
          checkOut: kolkataDate(row.check_out),
          roomsBooked: row.rooms_booked,
        })),
        totalRooms,
        kolkataDate(checkInDate),
        kolkataDate(checkOutDate),
      );
      if (roomsBooked > remaining) {
        const error = new Error(remaining === 0
          ? BOOKING_CONFLICT_MESSAGE
          : `Only ${remaining} room${remaining === 1 ? '' : 's'} left for these dates`);
        error.status = 409;
        throw error;
      }

      const cleaningFee = Number(listing.cleaning_fee);
      const serviceFee = Number(listing.service_fee);
      // Nightly rate is per room; cleaning/service fees are per booking.
      const totalPrice = totalNights * Number(listing.price) * roomsBooked + cleaningFee + serviceFee;
      // The guest booked against the total they saw; if the price
      // moved since, reject with the fresh total instead of silently
      // booking at a different amount.
      if (hasExpectedTotal && Math.abs(expectedTotalValue - totalPrice) > 1) {
        const error = new Error('The price for this stay has changed. Please review the updated total.');
        error.status = 409;
        error.totalPrice = totalPrice;
        throw error;
      }
      const { rows } = await client.query(
        `INSERT INTO bookings (
          id, listing_id, user_id, check_in, check_out, total_nights, nightly_price,
          cleaning_fee, service_fee, total_price, guests_count, rooms_booked, status, payment_status,
          cancellation_policy, check_in_time, check_out_time
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'confirmed','pending',$13,$14,$15)
        RETURNING id`,
        [
          randomUUID(), listingId, req.user.id, checkInDate, checkOutDate, totalNights,
          listing.price, cleaningFee, serviceFee, totalPrice, guestCount, roomsBooked,
          // Snapshot the terms the guest booked under; later listing
          // edits must not rewrite this booking's refund rules/times.
          listing.cancellation_policy || DEFAULT_CANCELLATION_POLICY,
          listing.check_in_time, listing.check_out_time,
        ]
      );
      return rows[0];
    });

    const { rows } = await pool.query(`${bookingSelect} WHERE b.id = $1`, [booking.id]);
    const created = rows[0];
    const stayDates = `${formatStayDate(created.check_in)} → ${formatStayDate(created.check_out)}`;
    await createNotificationSafe(pool, {
      userId: created.listing_host_id,
      type: 'booking',
      title: `New booking for ${created.listing_title}`,
      body: `${created.guest_name} booked ${stayDates} · ${created.guests_count} guest${created.guests_count === 1 ? '' : 's'}${created.rooms_booked > 1 ? ` · ${created.rooms_booked} rooms` : ''}.`,
      link: '/host-reservations',
    });
    await createNotificationSafe(pool, {
      userId: req.user.id,
      type: 'booking_confirmation',
      title: `Booking confirmed: ${created.listing_title}`,
      body: `Your stay is booked for ${stayDates}.`,
      link: '/dashboard',
    });
    res.status(201).json({ success: true, data: serializeBooking(created) });
  } catch (error) {
    if (error.totalPrice !== undefined) {
      return res.status(409).json({
        success: false,
        message: error.message,
        totalPrice: error.totalPrice,
        freshTotal: error.totalPrice,
        data: { totalPrice: error.totalPrice },
      });
    }
    return sendBookingError(res, error, 'createBooking');
  }
};

// Public booked ranges for a listing (future only, no guest info) so
// the calendar can grey out occupied nights. The listing itself stays
// visible and bookable for every other date.
export const getListingAvailability = async (req, res) => {
  try {
    const { rows: listingRows } = await pool.query(
      'SELECT id, total_rooms FROM listings WHERE id = $1 AND deleted_at IS NULL', [req.params.id],
    );
    if (!listingRows[0]) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }
    const totalRooms = Math.max(1, Math.round(Number(listingRows[0].total_rooms) || 1));
    const { rows } = await pool.query(
      `SELECT check_in, check_out, rooms_booked FROM bookings
       WHERE listing_id = $1 AND status = ANY($2) AND check_out > NOW()
       ORDER BY check_in`,
      [req.params.id, BLOCKING_BOOKING_STATUSES],
    );
    const occupancy = rows.map((row) => ({
      checkIn: kolkataDate(row.check_in),
      checkOut: kolkataDate(row.check_out),
      roomsBooked: Math.max(1, Math.round(Number(row.rooms_booked) || 1)),
    }));
    res.json({
      success: true,
      // data: only fully-booked nights (calendar greys these out).
      data: fullyBookedRanges(occupancy, totalRooms),
      // occupancy + totalRooms let the client show "X rooms left".
      occupancy,
      totalRooms,
    });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};

// Guest or host confirms arrival. Opens on the check-in date, closes
// on the checkout date (Asia/Kolkata); idempotent once checked in.
export const checkInBooking = async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT b.*, l.host_id AS listing_host_id, l.title AS listing_title,
                l.check_in_time AS listing_check_in_time,
                l.check_out_time AS listing_check_out_time,
                u.name AS guest_name
         FROM bookings b
         JOIN listings l ON l.id = b.listing_id
         JOIN users u ON u.id = b.user_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [req.params.id],
      );
      const booking = rows[0];
      if (!booking) {
        const error = new Error('Booking not found');
        error.status = 404;
        throw error;
      }
      const isGuest = booking.user_id === req.user.id;
      const isHost = booking.listing_host_id === req.user.id;
      if (!isGuest && !isHost && req.user.role !== 'admin') {
        const error = new Error('Not authorized to check in this reservation');
        error.status = 403;
        throw error;
      }
      if (booking.status === 'checked_in') return { booking, already: true, isGuest };
      const windowError = checkInWindowError(booking);
      if (windowError || !canCheckIn(booking)) {
        const error = new Error(windowError || 'Check-in is not open for this booking yet.');
        error.status = 409;
        throw error;
      }
      const checkedInAt = new Date();
      await client.query(
        `UPDATE bookings
         SET status = 'checked_in', checked_in_at = $2, updated_at = NOW()
         WHERE id = $1`,
        [booking.id, checkedInAt],
      );
      return {
        booking: { ...booking, status: 'checked_in', checked_in_at: checkedInAt },
        already: false,
        isGuest,
        checkedInAt,
      };
    });

    if (!result.already) {
      const { booking, checkedInAt } = result;
      const late = isLateCheckIn(booking, checkedInAt);
      const scheduled = formatCheckInTime(
        booking.check_in_time ?? booking.listing_check_in_time,
      );
      // Host hears about the arrival, kindly noting a late one.
      await createNotificationSafe(pool, {
        userId: booking.listing_host_id,
        type: 'booking_check_in',
        title: `Checked in: ${booking.listing_title}`,
        body: late && scheduled
          ? `${booking.guest_name} checked in at ${kolkataTime(checkedInAt)}, later than ${scheduled} — traffic happens. The stay runs until ${formatStayDate(booking.check_out)}.`
          : `${booking.guest_name} has checked in. The stay runs until ${formatStayDate(booking.check_out)}.`,
        link: '/host-reservations',
      });
      // Guest always gets the welcome, whoever tapped check-in.
      await createNotificationSafe(pool, {
        userId: booking.user_id,
        type: 'welcome',
        title: `Welcome to ${booking.listing_title} 🎉`,
        body: `Thank you, ${booking.guest_name?.split(' ')[0] || 'traveller'}! You're checked in. Checkout is ${formatStayDate(booking.check_out)}${formatCheckInTime(booking.check_out_time ?? booking.listing_check_out_time) ? ` by ${formatCheckInTime(booking.check_out_time ?? booking.listing_check_out_time)}` : ''}. Message your host any time you need something.`,
        link: '/dashboard',
      });
    }

    const { rows } = await pool.query(`${bookingSelect} WHERE b.id = $1`, [req.params.id]);
    res.json({
      success: true,
      message: result.already ? 'Already checked in' : 'Checked in successfully',
      data: serializeBooking(rows[0]),
    });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};

export const getMyBookings = async (req, res) => {
  try {
    await ensureCheckInReminders(pool, req.user.id);
    const { limit, offset } = parsePagination(req.query);
    const { rows } = await pool.query(
      `${bookingSelect} WHERE b.user_id = $1 ORDER BY b.created_at DESC LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );
    res.json({ success: true, data: rows.map(serializeBooking) });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};

// The stay the homepage prompt cares about: checking in today (or
// mid-stay) for the signed-in guest, else null.
export const getActiveStay = async (req, res) => {
  try {
    await ensureCheckInReminders(pool, req.user.id);
    const { rows } = await pool.query(
      `${bookingSelect}
       WHERE b.user_id = $1 AND b.status IN ('confirmed', 'checked_in')
         AND (b.check_in AT TIME ZONE 'Asia/Kolkata')::date
             <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
         AND (b.check_out AT TIME ZONE 'Asia/Kolkata')::date
             > (NOW() AT TIME ZONE 'Asia/Kolkata')::date
       ORDER BY b.check_in LIMIT 1`,
      [req.user.id],
    );
    res.json({ success: true, data: rows[0] ? serializeBooking(rows[0]) : null });
  } catch (error) {
    return sendBookingError(res, error, 'getActiveStay');
  }
};

export const getHostReservations = async (req, res) => {
  try {
    const { limit, offset } = parsePagination(req.query);
    const { rows } = await pool.query(
      `${bookingSelect} WHERE l.host_id = $1 ORDER BY b.created_at DESC LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );
    res.json({ success: true, data: rows.map(serializeBooking) });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};

// Cancel state machine: only a confirmed booking can be cancelled,
// exactly once, inside a row-locked transaction. Guests and hosts
// cancel before the check-in date (Asia/Kolkata); admins may cancel
// a confirmed booking any time before checkout. Checked-in,
// completed and already-cancelled bookings are a 409, and nobody is
// notified twice because the transition can only happen once.
export const cancelBooking = async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT b.*, l.host_id AS listing_host_id, l.title AS listing_title,
                l.cancellation_policy AS listing_cancellation_policy,
                u.name AS guest_name
         FROM bookings b
         JOIN listings l ON l.id = b.listing_id
         JOIN users u ON u.id = b.user_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [req.params.id],
      );
      const booking = rows[0];
      if (!booking) {
        const error = new Error('Booking not found');
        error.status = 404;
        throw error;
      }
      const isGuest = booking.user_id === req.user.id;
      const isHost = booking.listing_host_id === req.user.id;
      const isAdmin = req.user.role === 'admin';
      if (!isGuest && !isHost && !isAdmin) {
        const error = new Error('Not authorized to cancel this reservation');
        error.status = 403;
        throw error;
      }
      if (booking.status !== 'confirmed') {
        const error = new Error(
          booking.status === 'cancelled'
            ? 'This booking has already been cancelled.'
            : 'This booking can no longer be cancelled.',
        );
        error.status = 409;
        throw error;
      }
      const today = todayInKolkata();
      const checkInDate = kolkataDate(booking.check_in);
      const checkOutDate = kolkataDate(booking.check_out);
      const actorRole = isAdmin && !isGuest && !isHost ? 'admin' : isHost ? 'host' : 'guest';
      const tooLate = actorRole === 'admin'
        ? today >= checkOutDate
        : today >= checkInDate;
      if (tooLate) {
        const error = new Error(
          actorRole === 'guest'
            ? 'Bookings can only be cancelled before the check-in date.'
            : 'Only future bookings can be cancelled.',
        );
        error.status = 409;
        throw error;
      }

      const refundAmount = computeCancellationRefund(
        {
          ...booking,
          // Legacy rows have no snapshot; fall back to the listing's
          // current policy for those.
          cancellation_policy: booking.cancellation_policy || booking.listing_cancellation_policy,
        },
        { cancelledByRole: actorRole },
      );
      const totalPrice = Number(booking.total_price) || 0;
      // Fully refunded paid bookings read 'refunded'; a partial
      // refund keeps 'paid' with refund_amount recording the amount;
      // unpaid bookings stay 'pending' with a zero refund.
      const paymentStatus = booking.payment_status === 'paid'
        && refundAmount >= totalPrice && totalPrice > 0
        ? 'refunded'
        : booking.payment_status;
      await client.query(
        `UPDATE bookings
         SET status = 'cancelled',
             payment_status = $2,
             cancelled_by = $3,
             cancelled_by_role = $4,
             cancelled_at = NOW(),
             host_cancelled = $5,
             refund_amount = $6,
             updated_at = NOW()
         WHERE id = $1`,
        [booking.id, paymentStatus, req.user.id, actorRole, actorRole === 'host', refundAmount],
      );
      return { booking, actorRole, refundAmount };
    });

    const { booking, actorRole, refundAmount } = result;
    const stayDates = `${formatStayDate(booking.check_in)} → ${formatStayDate(booking.check_out)}`;
    // Tell the other party exactly once: guest cancels -> host,
    // host cancels -> guest, admin cancels -> both sides.
    const recipients = actorRole === 'guest'
      ? [booking.listing_host_id]
      : actorRole === 'host'
        ? [booking.user_id]
        : [booking.user_id, booking.listing_host_id];
    for (const recipientId of [...new Set(recipients)].filter((id) => id !== req.user.id)) {
      await createNotificationSafe(pool, {
        userId: recipientId,
        type: 'booking_cancelled',
        title: `Booking cancelled: ${booking.listing_title}`,
        body: actorRole === 'host'
          ? `Your host cancelled the stay (${stayDates}).${refundAmount > 0 ? ` A refund of ₹${refundAmount} will be processed.` : ''}`
          : `${booking.guest_name}'s stay (${stayDates}) was cancelled.`,
        link: recipientId === booking.listing_host_id ? '/host-reservations' : '/dashboard',
      });
    }

    const { rows } = await pool.query(`${bookingSelect} WHERE b.id = $1`, [booking.id]);
    res.json({
      success: true,
      message: 'Reservation cancelled successfully',
      data: serializeBooking(rows[0]),
    });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};

export const checkAvailability = async (req, res) => {
  try {
    const { listingId } = req.params;
    const { checkIn, checkOut } = req.query;
    const { rows: listingRows } = await pool.query(
      'SELECT id, total_rooms FROM listings WHERE id = $1 AND deleted_at IS NULL', [listingId],
    );
    if (!listingRows[0]) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }
    if (!checkIn || !checkOut) {
      const { rows } = await pool.query(
        `SELECT check_in, check_out, rooms_booked
         FROM bookings WHERE listing_id = $1 AND status = ANY($2) AND check_out > NOW()
         ORDER BY check_in`,
        [listingId, BLOCKING_BOOKING_STATUSES]
      );
      const occupancy = rows.map((row) => ({
        checkIn: kolkataDate(row.check_in),
        checkOut: kolkataDate(row.check_out),
        roomsBooked: Math.max(1, Math.round(Number(row.rooms_booked) || 1)),
      }));
      const totalRooms = Math.max(1, Math.round(Number(listingRows[0].total_rooms) || 1));
      return res.json({
        success: true,
        data: fullyBookedRanges(occupancy, totalRooms),
        occupancy,
        totalRooms,
      });
    }
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (!isValidDate(checkInDate) || !isValidDate(checkOutDate) || checkInDate >= checkOutDate) {
      return res.status(400).json({ success: false, message: 'A valid check-in and check-out date range is required' });
    }
    const { rows } = await pool.query(
      `SELECT check_in, check_out, rooms_booked FROM bookings
       WHERE listing_id = $1 AND status = ANY($4)
         AND check_in < $3 AND check_out > $2`,
      [listingId, checkInDate, checkOutDate, BLOCKING_BOOKING_STATUSES]
    );
    const totalRooms = Math.max(1, Math.round(Number(listingRows[0].total_rooms) || 1));
    const remaining = remainingRooms(
      rows.map((row) => ({
        checkIn: kolkataDate(row.check_in),
        checkOut: kolkataDate(row.check_out),
        roomsBooked: row.rooms_booked,
      })),
      totalRooms,
      kolkataDate(checkInDate),
      kolkataDate(checkOutDate),
    );
    res.json({ success: true, isAvailable: remaining > 0, remainingRooms: remaining, totalRooms });
  } catch (error) {
    return sendBookingError(res, error, 'booking');
  }
};
