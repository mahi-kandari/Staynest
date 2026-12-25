import express from 'express';
import {
  getNotifications,
  markNotificationRead,
  markNotificationsRead,
} from '../controllers/notificationController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', protect, getNotifications);
router.post('/read', protect, markNotificationsRead);
router.post('/:id/read', protect, markNotificationRead);

export default router;
