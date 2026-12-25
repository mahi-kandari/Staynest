import express from 'express';
import { getPublicProfile } from '../controllers/userController.js';
import { optionalProtect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public: anyone can view a host/guest profile. A signed-in owner
// additionally receives their own email/phone (isSelf).
router.get('/:id', optionalProtect, getPublicProfile);

export default router;
