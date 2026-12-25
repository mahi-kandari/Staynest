import express from 'express';
import {
  registerUser, loginUser, getMe, updateProfile, toggleFavorite, getFavorites,
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';

// Profile edits may carry one avatar photo; plain JSON still works
// because multer passes non-multipart requests through untouched.
const parseAvatar = (req, res, next) => {
  upload.single('avatar')(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next();
  });
};

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.put('/profile', protect, parseAvatar, updateProfile);
router.get('/favorites', protect, getFavorites);
router.post('/favorites/:listingId', protect, toggleFavorite);

export default router;
