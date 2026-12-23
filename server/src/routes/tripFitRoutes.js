import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { findTripFits } from '../controllers/tripFitController.js';

const router = express.Router();

router.post(
  '/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Trip Fit request limit reached. Try again in 15 minutes.' },
  }),
  findTripFits
);

export default router;
