import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { serializeBooking } from '../utils/serializers.js';

const bookingSelect = `
  SELECT b.*,
    EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review,
    (b.status IN ('confirmed', 'completed') AND b.check_out <= NOW()) AS is_completed,
    l.id AS listing_id, l.title AS listing_title, l.description AS listing_description,
    l.category AS listing_category, l.property_type AS listing_property_type,
    l.address AS listing_address, l.city AS listing_city, l.state AS listing_state,
    l.country AS listing_country, l.price AS listing_price,
    l.cleaning_fee AS listing_cleaning_fee, l.service_fee AS listing_service_fee,
    l.check_in_time AS listing_check_in_time, l.check_out_time AS listing_check_out_time,
    l.guests AS listing_guests, l.bedrooms AS listing_bedrooms, l.beds AS listing_beds,
    l.bathrooms AS listing_bathrooms, l.amenities AS listing_amenities,
    l.images AS listing_images, l.host_id AS listing_host_id,
    l.rating AS listing_rating, l.review_count AS listing_review_count,
    h.name AS listing_host_name, h.email AS listing_host_email, h.avatar AS listing_host_avatar,
    u.name AS guest_name, u.email AS guest_email, u.avatar AS guest_avatar
  FROM bookings b
  JOIN listings l ON l.id = b.listing_id
  JOIN users h ON h.id = l.host_id
  JOIN users u ON u.id = b.user_id
`;

const isValidDate = (date) => date instanceof Date && !Number.isNaN(date.getTime());

export const createBooking = async (req, res) => {
  try {
    const { listingId, checkIn, checkOut, guestsCount } = req.body;
    if (!listingId || !checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Please provide listing ID, check-in, and check-out dates' });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (!isValidDate(checkInDate) || !isValidDate(checkOutDate) || checkInDate >= checkOutDate) {
      return res.status(400).json({ success: false, message: 'Check-out date must be after check-in date' });
    }

    const booking = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [listingId]);
      const { rows: listingRows } = await client.query('SELECT * FROM listings WHERE id = $1', [listingId]);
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
      const guestCount = Number(guestsCount) || 1;
      if (guestCount < 1 || guestCount > listing.guests) {
        const error = new Error(`This listing accommodates up to ${listing.guests} guests`);
        error.status = 400;
        throw error;
      }
      const { rows: conflicts } = await client.query(
        `SELECT id FROM bookings
         WHERE listing_id = $1 AND status = 'confirmed'
           AND check_in < $3 AND check_out > $2 LIMIT 1`,
        [listingId, checkInDate, checkOutDate]
      );
      if (conflicts[0]) {
        const error = new Error('The requested dates are unavailable. Please select different dates.');
        error.status = 409;
        throw error;
      }

      const totalNights = Math.ceil((checkOutDate - checkInDate) / 86_400_000);
      const cleaningFee = Number(listing.cleaning_fee);
      const serviceFee = Number(listing.service_fee);
      const totalPrice = totalNights * Number(listing.price) + cleaningFee + serviceFee;
      const { rows } = await client.query(
        `INSERT INTO bookings (
          id, listing_id, user_id, check_in, check_out, total_nights, nightly_price,
          cleaning_fee, service_fee, total_price, guests_count, status, payment_status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'confirmed','pending')
        RETURNING id`,
        [
          randomUUID(), listingId, req.user.id, checkInDate, checkOutDate, totalNights,
          listing.price, cleaningFee, serviceFee, totalPrice, guestCount,
        ]
      );
      return rows[0];
    });

    const { rows } = await pool.query(`${bookingSelect} WHERE b.id = $1`, [booking.id]);
    res.status(201).json({ success: true, data: serializeBooking(rows[0]) });
  } catch (error) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `${bookingSelect} WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows.map(serializeBooking) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getHostReservations = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `${bookingSelect} WHERE l.host_id = $1 ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows.map(serializeBooking) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const cancelBooking = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    const booking = rows[0];
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this reservation' });
    }
    const { rows: updated } = await pool.query(
      `UPDATE bookings
       SET status = 'cancelled',
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
           updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [booking.id]
    );
    res.json({
      success: true,
      message: 'Reservation cancelled successfully',
      data: serializeBooking(updated[0]),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const checkAvailability = async (req, res) => {
  try {
    const { listingId } = req.params;
    const { checkIn, checkOut } = req.query;
    if (!checkIn || !checkOut) {
      const { rows } = await pool.query(
        `SELECT check_in AS "checkIn", check_out AS "checkOut"
         FROM bookings WHERE listing_id = $1 AND status = 'confirmed' AND check_out >= NOW()
         ORDER BY check_in`,
        [listingId]
      );
      return res.json({ success: true, data: rows });
    }
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (!isValidDate(checkInDate) || !isValidDate(checkOutDate) || checkInDate >= checkOutDate) {
      return res.status(400).json({ success: false, message: 'A valid check-in and check-out date range is required' });
    }
    const { rows } = await pool.query(
      `SELECT 1 FROM bookings WHERE listing_id = $1 AND status = 'confirmed'
       AND check_in < $3 AND check_out > $2 LIMIT 1`,
      [listingId, checkInDate, checkOutDate]
    );
    res.json({ success: true, isAvailable: !rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
