import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { getRoutes, getRouteCities } from '../controllers/routeController.js';

const router = express.Router();
router.get('/cities', getRouteCities);
router.get('/', rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }), getRoutes);
export default router;
