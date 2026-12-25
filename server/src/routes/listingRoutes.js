import express from 'express';
import {
  getListings,
  getListingById,
  createListing,
  updateListing,
  deleteListing,
  getMyListings,
} from '../controllers/listingController.js';
import { protect } from '../middleware/authMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';
import { requireHost } from '../middleware/hostMiddleware.js';
import { getListingAvailability } from '../controllers/bookingController.js';

const router = express.Router();

router.get('/', getListings);
router.get('/user/my-listings', protect, requireHost, getMyListings);
router.get('/:id/availability', getListingAvailability);
router.get('/:id', getListingById);
// Any signed-in user can publish a listing; a guest is promoted to
// host in the same transaction as their first successful listing.
router.post('/', protect, upload.array('images', 6), createListing);
router.put('/:id', protect, upload.array('images', 6), updateListing);
router.delete('/:id', protect, deleteListing);

export default router;
