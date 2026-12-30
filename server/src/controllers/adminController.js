import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import {
  parsePagination, validateAdminUserPatch, clampTotalRooms,
} from '../utils/admin.js';

// Every mutating admin action is audit-logged. Best-effort: a log
// failure must never roll back the action itself, so callers run it
// after the mutation commits and failures only warn.
const logAdminAction = async (req, action, targetType, targetId, details = {}) => {
  try {
    await pool.query(
      `INSERT INTO admin_actions (id, admin_id, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [randomUUID(), req.user.id, action, targetType, targetId, JSON.stringify(details)],
    );
  } catch (error) {
    console.warn('Admin audit log failed:', error.message);
  }
};

const searchClause = (search, columns, params) => {
  const term = typeof search === 'string' ? search.trim() : '';
  if (!term) return '';
  params.push(`%${term}%`);
  const ref = `$${params.length}`;
  return `WHERE (${columns.map((column) => `${column} ILIKE ${ref}`).join(' OR ')})`;
};

export const getAdminStats = async (req, res) => {
  try {
    const { rows: [counts] } = await pool.query(`
      SELECT
        (SELECT COUNT(*)::INTEGER FROM users) AS total_users,
        (SELECT COUNT(*)::INTEGER FROM users WHERE role = 'host') AS hosts,
        (SELECT COUNT(*)::INTEGER FROM users WHERE role = 'guest') AS guests,
        (SELECT COUNT(*)::INTEGER FROM users WHERE role = 'admin') AS admins,
        (SELECT COUNT(*)::INTEGER FROM users WHERE suspended_at IS NOT NULL) AS suspended_users,
        (SELECT COUNT(*)::INTEGER FROM listings WHERE deleted_at IS NULL) AS listings,
        (SELECT COUNT(*)::INTEGER FROM listings WHERE deleted_at IS NOT NULL) AS removed_listings,
        (SELECT COUNT(*)::INTEGER FROM bookings) AS bookings,
        (SELECT COUNT(*)::INTEGER FROM bookings WHERE status = 'cancelled') AS cancelled_bookings,
        (SELECT COUNT(*)::INTEGER FROM reviews) AS reviews,
        -- Revenue estimate: gross booking value of every non-cancelled
        -- booking (no payment integration yet, so this is booked
        -- value, not collected money).
        (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE status <> 'cancelled') AS revenue_estimate
    `);
    const { rows: recentBookings } = await pool.query(`
      SELECT b.id, b.check_in, b.check_out, b.rooms_booked, b.total_price,
             b.status, b.created_at, l.title AS listing_title,
             u.name AS guest_name, u.email AS guest_email
      FROM bookings b
      JOIN listings l ON l.id = b.listing_id
      JOIN users u ON u.id = b.user_id
      ORDER BY b.created_at DESC LIMIT 5`);
    const { rows: recentUsers } = await pool.query(`
      SELECT id, name, email, role, created_at FROM users
      ORDER BY created_at DESC LIMIT 5`);
    res.json({
      success: true,
      data: {
        totalUsers: counts.total_users,
        hosts: counts.hosts,
        guests: counts.guests,
        admins: counts.admins,
        suspendedUsers: counts.suspended_users,
        listings: counts.listings,
        removedListings: counts.removed_listings,
        bookings: counts.bookings,
        cancelledBookings: counts.cancelled_bookings,
        reviews: counts.reviews,
        revenueEstimate: Number(counts.revenue_estimate),
        recentBookings: recentBookings.map((row) => ({
          _id: row.id,
          listingTitle: row.listing_title,
          guestName: row.guest_name,
          guestEmail: row.guest_email,
          checkIn: row.check_in,
          checkOut: row.check_out,
          roomsBooked: row.rooms_booked,
          totalPrice: Number(row.total_price),
          status: row.status,
          createdAt: row.created_at,
        })),
        recentUsers: recentUsers.map((row) => ({
          _id: row.id, name: row.name, email: row.email,
          role: row.role, createdAt: row.created_at,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const listAdminUsers = async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const params = [];
    const where = searchClause(req.query.search, ['u.name', 'u.email'], params);
    const { rows: [{ total }] } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total FROM users u ${where}`, params,
    );
    const { rows } = await pool.query(`
      SELECT u.id, u.name, u.email, u.role, u.avatar, u.host_verified,
             u.suspended_at, u.created_at,
             (SELECT COUNT(*)::INTEGER FROM listings l WHERE l.host_id = u.id AND l.deleted_at IS NULL) AS listings_count,
             (SELECT COUNT(*)::INTEGER FROM bookings b WHERE b.user_id = u.id) AS bookings_count
      FROM users u ${where}
      ORDER BY u.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
    res.json({
      success: true,
      data: rows.map((row) => ({
        _id: row.id, name: row.name, email: row.email, role: row.role,
        avatar: row.avatar, hostVerified: Boolean(row.host_verified),
        suspended: Boolean(row.suspended_at), suspendedAt: row.suspended_at,
        listingsCount: row.listings_count, bookingsCount: row.bookings_count,
        createdAt: row.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const patchAdminUser = async (req, res) => {
  try {
    const { updates, error } = validateAdminUserPatch(req.body || {}, {
      actorId: req.user.id, targetId: req.params.id,
    });
    if (error) return res.status(400).json({ success: false, message: error });

    const sets = [];
    const values = [];
    if (updates.role !== undefined) {
      values.push(updates.role);
      sets.push(`role = $${values.length}`);
    }
    if (updates.suspended !== undefined) {
      sets.push(updates.suspended ? 'suspended_at = NOW()' : 'suspended_at = NULL');
    }
    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id, name, email, role, suspended_at, created_at`,
      values,
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'User not found' });
    await logAdminAction(req, 'user.update', 'user', rows[0].id, updates);
    return res.json({
      success: true,
      data: {
        _id: rows[0].id, name: rows[0].name, email: rows[0].email,
        role: rows[0].role, suspended: Boolean(rows[0].suspended_at),
        suspendedAt: rows[0].suspended_at, createdAt: rows[0].created_at,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listAdminListings = async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const params = [];
    const where = searchClause(
      req.query.search, ['l.title', 'l.city', 'h.name', 'h.email'], params,
    );
    const { rows: [{ total }] } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total FROM listings l JOIN users h ON h.id = l.host_id ${where}`,
      params,
    );
    const { rows } = await pool.query(`
      SELECT l.id, l.title, l.city, l.state, l.price, l.total_rooms,
             l.is_featured, l.deleted_at, l.rating, l.review_count, l.created_at,
             h.id AS host_id, h.name AS host_name, h.email AS host_email,
             (SELECT COUNT(*)::INTEGER FROM bookings b WHERE b.listing_id = l.id) AS bookings_count
      FROM listings l JOIN users h ON h.id = l.host_id ${where}
      ORDER BY l.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
    res.json({
      success: true,
      data: rows.map((row) => ({
        _id: row.id, title: row.title, city: row.city, state: row.state,
        price: Number(row.price), totalRooms: row.total_rooms,
        featured: Boolean(row.is_featured), removed: Boolean(row.deleted_at),
        deletedAt: row.deleted_at, rating: Number(row.rating),
        reviewCount: row.review_count, bookingsCount: row.bookings_count,
        host: { _id: row.host_id, name: row.host_name, email: row.host_email },
        createdAt: row.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const patchAdminListing = async (req, res) => {
  try {
    const body = req.body || {};
    const sets = [];
    const values = [];
    const details = {};
    if (body.totalRooms !== undefined) {
      const rooms = clampTotalRooms(body.totalRooms);
      if (rooms === null) {
        return res.status(400).json({ success: false, message: 'totalRooms must be a number' });
      }
      values.push(rooms);
      sets.push(`total_rooms = $${values.length}`);
      details.totalRooms = rooms;
    }
    if (body.featured !== undefined) {
      if (typeof body.featured !== 'boolean') {
        return res.status(400).json({ success: false, message: 'featured must be true or false' });
      }
      values.push(body.featured);
      sets.push(`is_featured = $${values.length}`);
      details.featured = body.featured;
    }
    if (body.removed !== undefined) {
      if (typeof body.removed !== 'boolean') {
        return res.status(400).json({ success: false, message: 'removed must be true or false' });
      }
      sets.push(body.removed ? 'deleted_at = NOW()' : 'deleted_at = NULL');
      details.removed = body.removed;
    }
    if (!sets.length) {
      return res.status(400).json({
        success: false,
        message: 'Nothing to update: send totalRooms, featured and/or removed',
      });
    }
    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE listings SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id, title, total_rooms, is_featured, deleted_at`,
      values,
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Listing not found' });
    await logAdminAction(req, 'listing.update', 'listing', rows[0].id, details);
    return res.json({
      success: true,
      data: {
        _id: rows[0].id, title: rows[0].title, totalRooms: rows[0].total_rooms,
        featured: Boolean(rows[0].is_featured), removed: Boolean(rows[0].deleted_at),
        deletedAt: rows[0].deleted_at,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteAdminListing = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `UPDATE listings SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 RETURNING id, title, deleted_at`,
      [req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Listing not found' });
    await logAdminAction(req, 'listing.remove', 'listing', rows[0].id, {});
    return res.json({
      success: true,
      data: { _id: rows[0].id, title: rows[0].title, removed: true, deletedAt: rows[0].deleted_at },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listAdminBookings = async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const params = [];
    const where = searchClause(
      req.query.search, ['l.title', 'g.name', 'g.email', 'h.name'], params,
    );
    const { rows: [{ total }] } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total FROM bookings b
       JOIN listings l ON l.id = b.listing_id
       JOIN users g ON g.id = b.user_id
       JOIN users h ON h.id = l.host_id ${where}`,
      params,
    );
    const { rows } = await pool.query(`
      SELECT b.id, b.check_in, b.check_out, b.total_nights, b.guests_count,
             b.rooms_booked, b.total_price, b.status, b.payment_status, b.created_at,
             l.id AS listing_id, l.title AS listing_title, l.city AS listing_city,
             g.id AS guest_id, g.name AS guest_name, g.email AS guest_email,
             h.id AS host_id, h.name AS host_name, h.email AS host_email
      FROM bookings b
      JOIN listings l ON l.id = b.listing_id
      JOIN users g ON g.id = b.user_id
      JOIN users h ON h.id = l.host_id ${where}
      ORDER BY b.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
    res.json({
      success: true,
      data: rows.map((row) => ({
        _id: row.id,
        listing: { _id: row.listing_id, title: row.listing_title, city: row.listing_city },
        guest: { _id: row.guest_id, name: row.guest_name, email: row.guest_email },
        host: { _id: row.host_id, name: row.host_name, email: row.host_email },
        checkIn: row.check_in, checkOut: row.check_out,
        totalNights: row.total_nights, guestsCount: row.guests_count,
        roomsBooked: row.rooms_booked, totalPrice: Number(row.total_price),
        status: row.status, paymentStatus: row.payment_status,
        createdAt: row.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const patchAdminBooking = async (req, res) => {
  try {
    if ((req.body || {}).status !== 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Admins can only cancel a booking: send { status: "cancelled" }',
      });
    }
    const { rows } = await pool.query(
      `UPDATE bookings
       SET status = 'cancelled', cancelled_by = $2, cancelled_by_role = 'admin',
           cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status <> 'cancelled'
       RETURNING id, status, cancelled_at`,
      [req.params.id, req.user.id],
    );
    if (!rows[0]) {
      const { rows: existing } = await pool.query(
        'SELECT id, status FROM bookings WHERE id = $1', [req.params.id],
      );
      if (!existing[0]) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }
      return res.status(400).json({ success: false, message: 'Booking is already cancelled' });
    }
    await logAdminAction(req, 'booking.cancel', 'booking', rows[0].id, {});
    return res.json({
      success: true,
      data: { _id: rows[0].id, status: rows[0].status, cancelledAt: rows[0].cancelled_at },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listAdminReviews = async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const params = [];
    const where = searchClause(
      req.query.search, ['r.comment', 'l.title', 'u.name', 'u.email'], params,
    );
    const { rows: [{ total }] } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total FROM reviews r
       JOIN listings l ON l.id = r.listing_id
       JOIN users u ON u.id = r.user_id ${where}`,
      params,
    );
    const { rows } = await pool.query(`
      SELECT r.id, r.rating, r.comment, r.is_sample, r.created_at,
             l.id AS listing_id, l.title AS listing_title,
             u.id AS guest_id, u.name AS guest_name, u.email AS guest_email
      FROM reviews r
      JOIN listings l ON l.id = r.listing_id
      JOIN users u ON u.id = r.user_id ${where}
      ORDER BY r.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
    res.json({
      success: true,
      data: rows.map((row) => ({
        _id: row.id, rating: Number(row.rating), comment: row.comment,
        isSample: Boolean(row.is_sample),
        listing: { _id: row.listing_id, title: row.listing_title },
        guest: { _id: row.guest_id, name: row.guest_name, email: row.guest_email },
        createdAt: row.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteAdminReview = async (req, res) => {
  try {
    const removed = await withTransaction(async (client) => {
      const { rows } = await client.query(
        'DELETE FROM reviews WHERE id = $1 RETURNING id, listing_id',
        [req.params.id],
      );
      if (!rows[0]) return null;
      // Keep the listing's cached rating/count honest after removal.
      await client.query(
        `UPDATE listings l
         SET rating = COALESCE((
               SELECT ROUND(AVG(r.rating::NUMERIC), 2) FROM reviews r WHERE r.listing_id = l.id
             ), 0),
             review_count = (
               SELECT COUNT(*)::INTEGER FROM reviews r WHERE r.listing_id = l.id
             )
         WHERE l.id = $1`,
        [rows[0].listing_id],
      );
      return rows[0];
    });
    if (!removed) return res.status(404).json({ success: false, message: 'Review not found' });
    await logAdminAction(req, 'review.delete', 'review', removed.id, {
      listingId: removed.listing_id,
    });
    return res.json({ success: true, data: { _id: removed.id, deleted: true } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listAdminActions = async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { rows } = await pool.query(`
      SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.created_at,
             u.name AS admin_name, u.email AS admin_email
      FROM admin_actions a
      LEFT JOIN users u ON u.id = a.admin_id
      ORDER BY a.created_at DESC
      LIMIT $1 OFFSET $2`,
    [limit, offset]);
    res.json({
      success: true,
      data: rows.map((row) => ({
        _id: row.id, action: row.action, targetType: row.target_type,
        targetId: row.target_id, details: row.details || {},
        admin: row.admin_name
          ? { name: row.admin_name, email: row.admin_email }
          : null,
        createdAt: row.created_at,
      })),
      pagination: { page, limit },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
