import 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { pool } from '../config/db.js';
import { serializeListing, serializeUser } from '../utils/serializers.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) throw new Error('JWT_SECRET must be configured');

const generateToken = (id) => jwt.sign({ id }, jwtSecret, { expiresIn: '30d' });

export const registerUser = async (req, res) => {
  try {
    const { name, email, password, role = 'guest' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide all required fields' });
    }
    if (!['guest', 'host'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role must be guest or host' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const id = randomUUID();
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);
    const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
    const { rows } = await pool.query(
      `INSERT INTO users (id, name, email, password, avatar, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, role, avatar, phone, bio, created_at`,
      [id, name.trim(), normalizedEmail, passwordHash, avatar, role]
    );
    res.status(201).json({
      success: true,
      data: { ...serializeUser(rows[0]), token: generateToken(id) },
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    const { rows: favoriteRows } = await pool.query(
      'SELECT listing_id FROM favorites WHERE user_id = $1',
      [user.id]
    );
    res.json({
      success: true,
      data: {
        ...serializeUser(user),
        favoriteListings: favoriteRows.map((favorite) => favorite.listing_id),
        token: generateToken(user.id),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMe = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.*, COALESCE(
        json_agg(f.listing_id) FILTER (WHERE f.listing_id IS NOT NULL), '[]'::json
      ) AS favorite_listings
       FROM users u LEFT JOIN favorites f ON f.user_id = u.id
       WHERE u.id = $1 GROUP BY u.id`,
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: serializeUser(rows[0], { includeFavorites: true }) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, email, phone, bio, password } = req.body;
    const updates = [];
    const values = [];
    const addUpdate = (column, value) => {
      values.push(value);
      updates.push(`${column} = $${values.length}`);
    };

    if (name) addUpdate('name', name.trim());
    if (email) addUpdate('email', email.trim().toLowerCase());
    if (phone !== undefined) addUpdate('phone', phone);
    if (bio !== undefined) addUpdate('bio', bio);
    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
      }
      addUpdate('password', await bcrypt.hash(password, 10));
    }
    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'No profile changes were provided' });
    }

    values.push(req.user.id);
    const { rows } = await pool.query(
      `UPDATE users SET ${updates.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id, name, email, role, avatar, phone, bio, created_at`,
      values
    );
    res.json({ success: true, data: serializeUser(rows[0]) });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ success: false, message: 'That email is already in use' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleFavorite = async (req, res) => {
  try {
    const listingId = req.params.listingId;
    const { rows: listingRows } = await pool.query('SELECT id FROM listings WHERE id = $1', [listingId]);
    if (!listingRows[0]) return res.status(404).json({ success: false, message: 'Listing not found' });

    const { rows: existing } = await pool.query(
      'SELECT 1 FROM favorites WHERE user_id = $1 AND listing_id = $2',
      [req.user.id, listingId]
    );
    if (existing[0]) {
      await pool.query('DELETE FROM favorites WHERE user_id = $1 AND listing_id = $2', [req.user.id, listingId]);
    } else {
      await pool.query('INSERT INTO favorites (user_id, listing_id) VALUES ($1, $2)', [req.user.id, listingId]);
    }
    const { rows: favorites } = await pool.query(
      'SELECT listing_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({
      success: true,
      data: { isFavorite: !existing[0], favoriteListings: favorites.map((favorite) => favorite.listing_id) },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getFavorites = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar
       FROM favorites f JOIN listings l ON l.id = f.listing_id
       JOIN users u ON u.id = l.host_id
       WHERE f.user_id = $1 ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows.map(serializeListing) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
