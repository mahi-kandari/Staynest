import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { deleteImageByUrl, uploadImageBuffer } from '../services/imageStorage.js';
import { summarizeReviews } from '../services/reviewSummaryService.js';
import { serializeReview } from '../utils/serializers.js';
import { isReviewBookingEligible } from '../utils/reviewEligibility.js';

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
      `SELECT r.*, u.name AS guest_name, u.avatar AS guest_avatar
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.listing_id = $1
       ORDER BY r.created_at DESC
       LIMIT 100`,
      [req.params.listingId]
    );
    const { rows: countRows } = await pool.query(
      'SELECT COUNT(*)::INTEGER AS total_count FROM reviews WHERE listing_id = $1',
      [req.params.listingId]
    );
    res.json({
      success: true,
      data: {
        reviews: rows.map(serializeReview),
        totalCount: countRows[0].total_count,
      },
    });
  } catch (error) {
    console.error('Failed to retrieve listing reviews:', error.message);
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
              EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
       FROM bookings b
       WHERE b.listing_id = $1 AND b.user_id = $2
         AND b.status IN ('confirmed', 'completed')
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
    const upcomingBookings = rows
      .filter((booking) => !booking.has_review && new Date(booking.check_out) > now)
      .map(toBooking);

    res.json({
      success: true,
      data: {
        eligibleBookings,
        upcomingBookings,
        reviewedBookingCount: rows.filter((booking) => booking.has_review).length,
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
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';

    if (!bookingId) {
      return res.status(400).json({ success: false, message: 'Select the completed booking you are reviewing.' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Choose a star rating from 1 to 5.' });
    }
    if (comment.length > 2000) {
      return res.status(400).json({ success: false, message: 'Review text must be 2,000 characters or fewer.' });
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
        `INSERT INTO reviews (id, listing_id, user_id, booking_id, rating, comment, photos)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [reviewId, listingId, req.user.id, bookingId, rating, comment, JSON.stringify(uploadedPhotoUrls)]
      );
      const { rows: [listingStats] } = await client.query(
        `UPDATE listings l
         SET rating = COALESCE((
               SELECT ROUND(AVG(r.rating), 2) FROM reviews r WHERE r.listing_id = l.id
             ), 0),
             review_count = (
               SELECT COUNT(*)::INTEGER FROM reviews r WHERE r.listing_id = l.id
             )
         WHERE l.id = $1
         RETURNING rating, review_count`,
        [listingId]
      );
      const { rows: [createdReview] } = await client.query(
        `SELECT r.*, u.name AS guest_name, u.avatar AS guest_avatar
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.id = $1`,
        [reviewId]
      );
      return { createdReview, listingStats };
    });

    reviewSummaryCache.delete(listingId);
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
              COALESCE(AVG(rating) FILTER (WHERE is_sample = FALSE), 0) AS average_rating,
              COALESCE(AVG(rating) FILTER (WHERE is_sample = TRUE), 0) AS sample_average_rating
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