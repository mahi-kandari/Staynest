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

const router = express.Router();

router.get('/', getListings);
router.get('/user/my-listings', protect, requireHost, getMyListings);
router.get('/:id', getListingById);
router.post('/', protect, requireHost, upload.array('images', 6), createListing);
router.put('/:id', protect, upload.array('images', 6), updateListing);
router.delete('/:id', protect, deleteListing);

export default router;
