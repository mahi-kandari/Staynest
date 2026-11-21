import express from 'express';
import {
  createBooking,
  getMyBookings,
  getHostReservations,
  cancelBooking,
  checkAvailability,
} from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/', protect, createBooking);
router.get('/my-bookings', protect, getMyBookings);
router.get('/host-reservations', protect, getHostReservations);
router.put('/:id/cancel', protect, cancelBooking);
router.get('/check-availability/:listingId', checkAvailability);

export default router;
