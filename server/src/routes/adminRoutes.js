import express from 'express';
import {
  getAdminStats,
  listAdminUsers, patchAdminUser,
  listAdminListings, patchAdminListing, deleteAdminListing,
  listAdminBookings, patchAdminBooking,
  listAdminReviews, deleteAdminReview,
  listAdminActions,
} from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/adminMiddleware.js';

const router = express.Router();

// Every admin endpoint: authenticated AND role = 'admin'.
router.use(protect, requireAdmin);

router.get('/stats', getAdminStats);
router.get('/users', listAdminUsers);
router.patch('/users/:id', patchAdminUser);
router.get('/listings', listAdminListings);
router.patch('/listings/:id', patchAdminListing);
router.delete('/listings/:id', deleteAdminListing);
router.get('/bookings', listAdminBookings);
router.patch('/bookings/:id', patchAdminBooking);
router.get('/reviews', listAdminReviews);
router.delete('/reviews/:id', deleteAdminReview);
router.get('/actions', listAdminActions);

export default router;
