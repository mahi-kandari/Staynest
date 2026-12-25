import express from 'express';
import {
  createBooking,
  getMyBookings,
  getHostReservations,
  cancelBooking,
  checkAvailability,
  checkInBooking,
  getActiveStay,
} from '../controllers/bookingController.js';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { protect } from '../middleware/authMiddleware.js';
import { requireHost } from '../middleware/hostMiddleware.js';

// Booking creation is the spam/inventory-locking surface: 10 attempts
// per hour per user (falling back to IP before auth resolves a user).
export const createBookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many booking attempts. Please try again in an hour.',
    });
  },
});

const router = express.Router();

router.post('/', protect, createBookingLimiter, createBooking);
router.get('/my-bookings', protect, getMyBookings);
router.get('/active-stay', protect, getActiveStay);
router.get('/host-reservations', protect, requireHost, getHostReservations);
router.put('/:id/cancel', protect, cancelBooking);
router.post('/:id/check-in', protect, checkInBooking);
router.get('/check-availability/:listingId', checkAvailability);

export default router;
