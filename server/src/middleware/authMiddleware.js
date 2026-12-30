import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) throw new Error('JWT_SECRET must be configured');

export const protect = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }

  try {
    const { id } = jwt.verify(authorization.slice(7), jwtSecret);
    const { rows } = await pool.query(
      'SELECT id, name, email, role, avatar, phone, bio, location, languages, work, host_verified, suspended_at, created_at FROM users WHERE id = $1',
      [id]
    );
    if (!rows[0]) {
      return res.status(401).json({ success: false, message: 'User not found for this token' });
    }
    if (rows[0].suspended_at) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended. Please contact Staynest support.',
      });
    }
    req.user = { ...rows[0], _id: rows[0].id };
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Not authorized, invalid token' });
    }
    next(error);
  }
};

// Like protect, but never rejects: public pages (a user's profile)
// render for everyone, and a valid token only adds "this is you"
// context. An expired/invalid token simply means anonymous here.
export const optionalProtect = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) return next();
  try {
    const { id } = jwt.verify(authorization.slice(7), jwtSecret);
    const { rows } = await pool.query('SELECT id, role FROM users WHERE id = $1 AND suspended_at IS NULL', [id]);
    if (rows[0]) req.user = { ...rows[0], _id: rows[0].id };
  } catch {
    // Anonymous view.
  }
  return next();
};
