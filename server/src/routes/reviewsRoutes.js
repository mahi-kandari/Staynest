import express from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  createHostReview,
  createReview,
  getHostReviews,
  getListingReviews,
  getReviewEligibility,
  getReviewSummary,
} from '../controllers/reviewsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';

const router = express.Router();

const parseReviewPhotos = (req, res, next) => {
  upload.array('photos', 6)(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next();
  });
};

const reviewSummaryLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Review summary limit reached. Try again in 15 minutes.' },
});

// Mounted at /api/reviews (host reviews) and /api/listings (stay reviews).
router.post('/host', protect, createHostReview);
router.get('/host/:hostId', getHostReviews);
router.get('/:listingId/reviews', getListingReviews);
router.get('/:listingId/reviews/eligibility', protect, getReviewEligibility);
router.post('/:listingId/reviews', protect, parseReviewPhotos, createReview);
router.get('/:listingId/reviews/summary', reviewSummaryLimit, getReviewSummary);

export default router;