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
      'SELECT id, name, email, role, avatar, phone, bio FROM users WHERE id = $1',
      [id]
    );
    if (!rows[0]) {
      return res.status(401).json({ success: false, message: 'User not found for this token' });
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
