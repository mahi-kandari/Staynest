import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { initializeDatabase, pool } from './config/db.js';
import { createCorsOriginHandler, parseAllowedOrigins } from './config/cors.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { errorHandler } from './middleware/errorHandler.js';
import { getJwtSecret } from './middleware/jwtSecret.js';

import authRoutes from './routes/authRoutes.js';
import listingRoutes from './routes/listingRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import reviewsRoutes from './routes/reviewsRoutes.js';
import tripFitRoutes from './routes/tripFitRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import userRoutes from './routes/userRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

// Fail fast at startup on a missing/weak JWT secret in production
// (warn-only in development) instead of discovering it per-request.
getJwtSecret();

const app = express();
const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_URL);

app.disable('x-powered-by');
// Behind Render's (or any production) reverse proxy, trust exactly
// one hop so req.ip / rate limiting see the real client address
// without letting clients spoof X-Forwarded-For chains.
if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
  app.set('trust proxy', 1);
}

app.use(securityHeaders());
app.use(cors({
  // Production: CLIENT_URL origins only. Local development also allows
  // localhost / 127.0.0.1 on any port (Vite may run on 5174, 5175, ...).
  origin: createCorsOriginHandler({
    allowedOrigins,
    nodeEnv: process.env.NODE_ENV,
  }),
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb', parameterLimit: 100 }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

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
app.use('/api/reviews', reviewsRoutes);
app.use('/api/listings', reviewsRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/trip-fit', tripFitRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API route not found',
  });
});

// Generic 500s (full detail logged server-side), 403 for CORS
// rejections, safe messages for bad JSON / oversized / upload errors.
app.use(errorHandler);

const startServer = async () => {
  try {
    await initializeDatabase();
  } catch (error) {
    // Migrations are best-effort; even an unexpected failure must not
    // stop the API from listening (a dead process looks like a 502
    // through the Vite proxy and hides the real error).
    console.error(
      'Database initialization failed; starting API anyway so '
      + '/api/health can report status:',
      error.message,
    );
  }
  const port = process.env.PORT || 5001;
  const server = app.listen(port, () => {
    console.log(`Staynest API running in ${process.env.NODE_ENV || 'development'} mode on port ${port}`);
  });
  // Graceful shutdown: stop accepting requests, drain in-flight
  // ones, close the DB pool; force-exit if draining stalls.
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down gracefully...`);
    const force = setTimeout(() => process.exit(1), 10000);
    force.unref();
    server.close(async () => {
      try { await pool.end(); } catch { /* already closed */ }
      clearTimeout(force);
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((error) => {
    console.error('Failed to start Staynest API:', error.message);
    process.exit(1);
  });
}

export default app;
