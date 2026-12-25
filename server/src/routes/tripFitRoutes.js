import express from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import {
  findTripFits,
  transcribeTripFitVoice,
} from '../controllers/tripFitController.js';
import {
  MAX_AUDIO_BYTES,
  validateAudioUpload,
} from '../services/voiceTranscriptionService.js';

const router = express.Router();

const voiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
    fields: 4,
    fieldSize: 16 * 1024,
    fieldNameSize: 100,
    parts: 8,
    headerPairs: 100,
  },
  fileFilter: (req, file, callback) => {
    try {
      // Buffer is not populated during fileFilter; validate type/name here
      // and the complete file again in the transcription service.
      validateAudioUpload({ ...file, buffer: Buffer.from([1]), size: 1 });
      callback(null, true);
    } catch (error) {
      callback(error);
    }
  },
});

const uploadVoice = (req, res, next) => {
  voiceUpload.single('audio')(req, res, (error) => {
    if (!error) return next();
    if (error?.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: 'Voice clip must be 10 MB or smaller.',
      });
    }
    return res.status(error.status || 400).json({
      success: false,
      message: error.expose
        ? error.message
        : 'Voice clip could not be uploaded. Please try again.',
    });
  });
};

router.post(
  '/transcribe',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Voice limit reached, try typing',
    },
  }),
  uploadVoice,
  transcribeTripFitVoice
);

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
