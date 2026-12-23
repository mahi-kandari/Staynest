import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { initializeDatabase, pool } from './config/db.js';

import authRoutes from './routes/authRoutes.js';
import listingRoutes from './routes/listingRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import reviewsRoutes from './routes/reviewsRoutes.js';
import tripFitRoutes from './routes/tripFitRoutes.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim());

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      message: 'Staynest API and PostgreSQL are functioning normally',
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(503).json({ status: 'error', message: 'PostgreSQL is unavailable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/listings', reviewsRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/trip-fit', tripFitRoutes);

app.use((err, req, res, next) => {
  console.error('Server error:', err.stack || err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API Route not found - ${req.originalUrl}`,
  });
});

const startServer = async () => {
  await initializeDatabase();
  const port = process.env.PORT || 5001;
  app.listen(port, () => {
    console.log(`Staynest API running in ${process.env.NODE_ENV || 'development'} mode on port ${port}`);
  });
};

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((error) => {
    console.error('Failed to start Staynest API:', error.message);
    process.exit(1);
  });
}

export default app;
