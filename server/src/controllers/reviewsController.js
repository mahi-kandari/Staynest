import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { deleteImageByUrl, uploadImageBuffer } from '../services/imageStorage.js';
import { summarizeReviews } from '../services/reviewSummaryService.js';
import { serializeHostReview, serializeReview } from '../utils/serializers.js';
import { hostReviewEligibilityError, validateHostReviewInput } from '../utils/hostReviews.js';
import { isReviewBookingEligible } from '../utils/reviewEligibility.js';
import { sanitiseBrandText } from '../utils/brandText.js';
import { createNotificationSafe } from '../utils/notifications.js';
import {
  buildListingReviewStatsQuery,
  buildReviewStats,
  numericSql,
  summarizeReviewRatings,
  validateCategoryRatings,
} from '../utils/reviewRatings.js';

const SUMMARY_REVIEW_LIMIT = 30;
const SUMMARY_CACHE_TTL_MS = 60 * 60 * 1000;
const reviewSummaryCache = new Map();

const queryReviewableBooking = async (queryable, { bookingId, listingId, userId }, lock = false) => {
  const { rows } = await queryable.query(
    `SELECT b.id, b.status, b.check_out,
            EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
     FROM bookings b
     WHERE b.id = $1 AND b.listing_id = $2 AND b.user_id = $3
     ${lock ? 'FOR UPDATE OF b' : ''}`,
    [bookingId, listingId, userId]
  );
  return rows[0] || null;
};

const reviewEligibilityError = (booking) => {
  if (!booking) {
    const error = new Error('Only the guest who booked this property can review this stay.');
    error.status = 403;
    return error;
  }
  if (booking.has_review) {
    const error = new Error('You have already reviewed this booking.');
    error.status = 409;
    return error;
  }
  if (!isReviewBookingEligible(booking)) {
    const error = new Error(
      booking.status === 'cancelled'
        ? 'Cancelled bookings cannot be reviewed.'
        : 'You can submit a review after your checkout date.'
    );
    error.status = 403;
    return error;
  }
  return null;
};

const cleanupUploadedPhotos = async (urls) => {
  const results = await Promise.allSettled(
    urls.map((url) => deleteImageByUrl(url, 'staynest/reviews'))
  );
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Cloudinary review-photo cleanup failed:', result.reason.message);
    } else if (result.value === false) {
      console.warn('Skipped Cloudinary review-photo cleanup outside the review-owned folder.');
    }
  }
};

const ensureListingExists = async (listingId) => {
  const { rows } = await pool.query('SELECT id FROM listings WHERE id = $1', [listingId]);
  return Boolean(rows[0]);
};

export const getListingReviews = async (req, res) => {
  try {
    if (!await ensureListingExists(req.params.listingId)) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    const { rows } = await pool.query(
      `SELECT r.*, u.name AS guest_name, u.avatar AS guest_avatar,
              u.created_at AS guest_created_at
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.listing_id = $1
       ORDER BY r.created_at DESC
       LIMIT 100`,
      [req.params.listingId]
    );
    // Stats must never take the reviews list down with them: on any
    // aggregate failure, log the full error and derive stats in JS
    // from the rows already fetched.
    let stats;
    try {
      const { rows: [statsRow] } = await pool.query(
        buildListingReviewStatsQuery(),
        [req.params.listingId]
      );
      stats = buildReviewStats(statsRow);
    } catch (statsError) {
      console.error(
        'Listing review stats query failed, falling back to JS summary:',
        statsError
      );
      stats = summarizeReviewRatings(rows);
    }
    res.json({
      success: true,
      data: {
        reviews: rows.map(serializeReview),
        totalCount: stats.totalCount,
        stats,
      },
    });
  } catch (error) {
    console.error('Failed to retrieve listing reviews:', error);
    res.status(500).json({ success: false, message: 'Could not load reviews right now.' });
  }
};

export const getReviewEligibility = async (req, res) => {
  try {
    if (!await ensureListingExists(req.params.listingId)) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    const { rows } = await pool.query(
      `SELECT b.id, b.check_in, b.check_out, b.status,
              EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review,
              EXISTS (SELECT 1 FROM host_reviews hr WHERE hr.booking_id = b.id) AS has_host_review
       FROM bookings b
       WHERE b.listing_id = $1 AND b.user_id = $2
         AND b.status IN ('confirmed', 'checked_in', 'completed')
       ORDER BY b.check_out DESC`,
      [req.params.listingId, req.user.id]
    );
    const now = new Date();
    const toBooking = (booking) => ({
      id: booking.id,
      checkIn: booking.check_in,
      checkOut: booking.check_out,
    });
    const eligibleBookings = rows
      .filter((booking) => !booking.has_review && isReviewBookingEligible(booking, now))
      .map(toBooking);
    const eligibleHostBookings = rows
      .filter((booking) => !booking.has_host_review && isReviewBookingEligible(booking, now))
      .map(toBooking);
    const upcomingBookings = rows
      .filter((booking) => !booking.has_review && new Date(booking.check_out) > now)
      .map(toBooking);

    res.json({
      success: true,
      data: {
        eligibleBookings,
        eligibleHostBookings,
        upcomingBookings,
        reviewedBookingCount: rows.filter((booking) => booking.has_review).length,
        hostReviewedBookingCount: rows.filter((booking) => booking.has_host_review).length,
      },
    });
  } catch (error) {
    console.error('Failed to check review eligibility:', error.message);
    res.status(500).json({ success: false, message: 'Could not check review eligibility right now.' });
  }
};

export const createReview = async (req, res) => {
  const uploadedPhotoUrls = [];
  try {
    const bookingId = typeof req.body.bookingId === 'string' ? req.body.bookingId.trim() : '';
    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === 'string' ? sanitiseBrandText(req.body.comment.trim()) : '';

    if (!bookingId) {
      return res.status(400).json({ success: false, message: 'Select the completed booking you are reviewing.' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Choose a star rating from 1 to 5.' });
    }
    if (comment.length > 2000) {
      return res.status(400).json({ success: false, message: 'Review text must be 2,000 characters or fewer.' });
    }
    const { error: categoryError, value: categoryRatings } = validateCategoryRatings(req.body);
    if (categoryError) {
      return res.status(400).json({ success: false, message: categoryError });
    }

    const listingId = req.params.listingId;
    if (!await ensureListingExists(listingId)) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }
    const bookingContext = { bookingId, listingId, userId: req.user.id };
    const initialBooking = await queryReviewableBooking(pool, bookingContext);
    const initialEligibilityError = reviewEligibilityError(initialBooking);
    if (initialEligibilityError) {
      return res.status(initialEligibilityError.status).json({
        success: false,
        message: initialEligibilityError.message,
      });
    }

    for (const file of req.files || []) {
      const image = await uploadImageBuffer(file.buffer, 'staynest/reviews');
      uploadedPhotoUrls.push(image.url);
    }

    const result = await withTransaction(async (client) => {
      const booking = await queryReviewableBooking(client, bookingContext, true);
      const eligibilityError = reviewEligibilityError(booking);
      if (eligibilityError) throw eligibilityError;

      await client.query('SELECT id FROM listings WHERE id = $1 FOR UPDATE', [listingId]);
      const reviewId = randomUUID();
      await client.query(
        `INSERT INTO reviews (
           id, listing_id, user_id, booking_id, rating,
           cleanliness, accuracy, checkin, communication, location, value_rating,
           comment, photos
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
        [
          reviewId, listingId, req.user.id, bookingId, rating,
          categoryRatings.cleanliness, categoryRatings.accuracy, categoryRatings.checkin,
          categoryRatings.communication, categoryRatings.location, categoryRatings.value,
          comment, JSON.stringify(uploadedPhotoUrls),
        ]
      );
      const { rows: [listingStats] } = await client.query(
        `UPDATE listings l
         SET rating = COALESCE((
               SELECT ROUND(AVG(${numericSql('r.rating')}), 2) FROM reviews r WHERE r.listing_id = l.id
             ), 0),
             review_count = (
               SELECT COUNT(*)::INTEGER FROM reviews r WHERE r.listing_id = l.id
             )
         WHERE l.id = $1
         RETURNING rating, review_count`,
        [listingId]
      );
      const { rows: [createdReview] } = await client.query(
        `SELECT r.*, u.name AS guest_name, u.avatar AS guest_avatar,
                u.created_at AS guest_created_at
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.id = $1`,
        [reviewId]
      );
      return { createdReview, listingStats };
    });

    reviewSummaryCache.delete(listingId);
    const { rows: listingRows } = await pool.query(
      'SELECT host_id, title FROM listings WHERE id = $1',
      [listingId],
    );
    if (listingRows[0] && listingRows[0].host_id !== req.user.id) {
      await createNotificationSafe(pool, {
        userId: listingRows[0].host_id,
        type: 'review',
        title: `New ${rating}-star review for ${listingRows[0].title}`,
        body: comment || `${req.user.name} reviewed their stay.`,
        link: `/listings/${listingId}`,
      });
    }
    res.status(201).json({
      success: true,
      data: {
        review: serializeReview(result.createdReview),
        rating: Number(result.listingStats.rating),
        reviewCount: result.listingStats.review_count,
      },
    });
  } catch (error) {
    await cleanupUploadedPhotos(uploadedPhotoUrls);
    console.error('Review submission failed:', error.message);
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'You have already reviewed this booking.' });
    }
    res.status(error.status || 500).json({
      success: false,
      message: error.message || 'Could not submit your review right now.',
    });
  }
};

export const getReviewSummary = async (req, res) => {
  try {
    const listingId = req.params.listingId;
    if (!await ensureListingExists(listingId)) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    const { rows: [counts] } = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE is_sample = FALSE)::INTEGER AS total_reviews,
              COUNT(*) FILTER (WHERE is_sample = FALSE AND BTRIM(comment) <> '')::INTEGER AS written_reviews,
              COUNT(*) FILTER (WHERE is_sample = TRUE)::INTEGER AS sample_reviews,
              COUNT(*) FILTER (WHERE is_sample = TRUE AND BTRIM(comment) <> '')::INTEGER AS sample_written_reviews,
              MAX(created_at) FILTER (WHERE is_sample = FALSE) AS latest_review_at,
              MAX(created_at) FILTER (WHERE is_sample = TRUE) AS latest_sample_review_at,
              COALESCE(AVG(${numericSql('rating')}) FILTER (WHERE is_sample = FALSE), 0) AS average_rating,
              COALESCE(AVG(${numericSql('rating')}) FILTER (WHERE is_sample = TRUE), 0) AS sample_average_rating
       FROM reviews
       WHERE listing_id = $1`,
      [listingId]
    );
    const source = counts.written_reviews >= 3
      ? 'guest'
      : counts.sample_written_reviews >= 3
        ? 'demo'
        : null;
    if (!source) {
      return res.json({
        success: true,
        data: {
          available: false,
          totalReviews: counts.total_reviews + counts.sample_reviews,
        },
      });
    }

    const isSampleSource = source === 'demo';
    const totalReviews = isSampleSource ? counts.sample_reviews : counts.total_reviews;
    const latestReviewAt = isSampleSource ? counts.latest_sample_review_at : counts.latest_review_at;
    const averageRating = isSampleSource ? counts.sample_average_rating : counts.average_rating;
    const { rows: reviews } = await pool.query(
      `SELECT id, comment FROM reviews
       WHERE listing_id = $1 AND is_sample = $2 AND BTRIM(comment) <> ''
       ORDER BY created_at DESC
      LIMIT $3`,
      [listingId, isSampleSource, SUMMARY_REVIEW_LIMIT]
    );
    const cacheSignature = `${source}:${totalReviews}:${latestReviewAt?.toISOString()}`;
    const cached = reviewSummaryCache.get(listingId);
    if (cached?.signature === cacheSignature && Date.now() - cached.generatedAt < SUMMARY_CACHE_TTL_MS) {
      return res.json({ success: true, data: cached.data });
    }

    const summary = await summarizeReviews(reviews);
    if (!summary) {
      return res.json({
        success: true,
        data: {
          available: false,
          totalReviews,
        },
      });
    }
    const data = {
      available: true,
      ...summary,
      averageRating: Number(averageRating),
      totalReviews,
      summarizedReviews: reviews.length,
      source,
    };
    reviewSummaryCache.set(listingId, {
      signature: cacheSignature,
      generatedAt: Date.now(),
      data,
    });
    if (reviewSummaryCache.size > 300) {
      reviewSummaryCache.delete(reviewSummaryCache.keys().next().value);
    }
    res.json({ success: true, data });
  } catch (error) {
    console.error('AI review summary failed:', error.message);
    res.status(error.status || 502).json({
      success: false,
      message: error.message || 'Could not summarize reviews right now.',
    });
  }
};

const queryHostReviewableBooking = async (queryable, bookingId, lock = false) => {
  const { rows } = await queryable.query(
    `SELECT b.id, b.listing_id, b.user_id, b.status, b.check_out,
            l.host_id,
            EXISTS (SELECT 1 FROM host_reviews hr WHERE hr.booking_id = b.id) AS has_host_review
     FROM bookings b
     JOIN listings l ON l.id = b.listing_id
     WHERE b.id = $1
     ${lock ? 'FOR UPDATE OF b' : ''}`,
    [bookingId]
  );
  return rows[0] || null;
};

// POST /api/reviews/host — review the host of a completed stay.
// One per booking, enforced by the UNIQUE booking_id as well.
export const createHostReview = async (req, res) => {
  try {
    const { value, error } = validateHostReviewInput(req.body);
    if (error) return res.status(400).json({ success: false, message: error });

    const initialBooking = await queryHostReviewableBooking(pool, value.bookingId);
    const initialError = hostReviewEligibilityError(initialBooking, req.user.id);
    if (initialError) {
      return res.status(initialError.status).json({ success: false, message: initialError.message });
    }

    const created = await withTransaction(async (client) => {
      const booking = await queryHostReviewableBooking(client, value.bookingId, true);
      const eligibilityError = hostReviewEligibilityError(booking, req.user.id);
      if (eligibilityError) throw eligibilityError;
      const reviewId = randomUUID();
      await client.query(
        `INSERT INTO host_reviews (
           id, booking_id, listing_id, host_id, guest_id,
           rating, communication, hospitality, accuracy, comment
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          reviewId, booking.id, booking.listing_id, booking.host_id, req.user.id,
          value.rating, value.communication, value.hospitality, value.accuracy, value.comment,
        ]
      );
      const { rows } = await client.query(
        `SELECT hr.*, u.name AS guest_name, u.avatar AS guest_avatar,
                l.title AS listing_title
         FROM host_reviews hr
         JOIN users u ON u.id = hr.guest_id
         JOIN listings l ON l.id = hr.listing_id
         WHERE hr.id = $1`,
        [reviewId]
      );
      return rows[0];
    });

    if (created.host_id !== req.user.id) {
      await createNotificationSafe(pool, {
        userId: created.host_id,
        type: 'host_review',
        title: `New host review from ${created.guest_name}`,
        body: `${Number(created.rating)} stars for hosting ${created.listing_title}.`,
        link: `/users/${created.host_id}`,
      });
    }
    res.status(201).json({ success: true, data: { hostReview: serializeHostReview(created) } });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'You have already reviewed your host for this booking.',
      });
    }
    console.error('Host review submission failed:', error.message);
    res.status(error.status || 500).json({
      success: false,
      message: error.message || 'Could not submit your host review right now.',
    });
  }
};

// GET /api/reviews/host/:hostId
export const getHostReviews = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT hr.*, u.name AS guest_name, u.avatar AS guest_avatar,
              l.title AS listing_title
       FROM host_reviews hr
       JOIN users u ON u.id = hr.guest_id
       JOIN listings l ON l.id = hr.listing_id
       WHERE hr.host_id = $1
       ORDER BY hr.created_at DESC
       LIMIT 100`,
      [req.params.hostId]
    );
    const { rows: [stats] } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total_count, AVG(${numericSql('rating')}) AS rating,
              AVG(${numericSql('communication')}) AS communication,
              AVG(${numericSql('hospitality')}) AS hospitality,
              AVG(${numericSql('accuracy')}) AS accuracy
       FROM host_reviews WHERE host_id = $1`,
      [req.params.hostId]
    );
    const num = (value) => (value === null || value === undefined ? null : Number(value));
    res.json({
      success: true,
      data: {
        reviews: rows.map(serializeHostReview),
        totalCount: stats.total_count,
        rating: num(stats.rating),
        communication: num(stats.communication),
        hospitality: num(stats.hospitality),
        accuracy: num(stats.accuracy),
      },
    });
  } catch (error) {
    console.error('Failed to retrieve host reviews:', error.message);
    res.status(500).json({ success: false, message: 'Could not load host reviews right now.' });
  }
};
