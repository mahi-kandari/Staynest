import express from 'express';
import {
  createMessage,
  getConversationThread,
  getConversations,
  getInbox,
  getUnreadCount,
} from '../controllers/messageController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/', protect, createMessage);
router.post('/reply', protect, createMessage);
router.get('/inbox', protect, getInbox);
router.get('/unread-count', protect, getUnreadCount);
router.get('/conversations', protect, getConversations);
router.get('/conversations/:listingId/:otherUserId', protect, getConversationThread);

export default router;
