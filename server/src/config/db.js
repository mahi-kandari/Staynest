import 'dotenv/config';
import pg from 'pg';
import { getPostgresSslConfig } from './postgresSsl.js';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be configured');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: getPostgresSslConfig(),
});

export const initializeDatabase = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'host', 'admin')),
      phone TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Trending',
      property_type TEXT NOT NULL DEFAULT 'Entire place',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL,
      price NUMERIC(12, 2) NOT NULL CHECK (price > 0),
      cleaning_fee NUMERIC(12, 2) NOT NULL DEFAULT 200,
      service_fee NUMERIC(12, 2) NOT NULL DEFAULT 300,
      check_in_time TEXT NOT NULL DEFAULT '14:00',
      check_out_time TEXT NOT NULL DEFAULT '11:00',
      guests INTEGER NOT NULL DEFAULT 2 CHECK (guests > 0),
      bedrooms INTEGER NOT NULL DEFAULT 1,
      beds INTEGER NOT NULL DEFAULT 1,
      bathrooms NUMERIC(4, 1) NOT NULL DEFAULT 1,
      amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
      images JSONB NOT NULL DEFAULT '[]'::jsonb,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      check_in TIMESTAMPTZ NOT NULL,
      check_out TIMESTAMPTZ NOT NULL,
      total_nights INTEGER NOT NULL CHECK (total_nights > 0),
      nightly_price NUMERIC(12, 2) NOT NULL,
      cleaning_fee NUMERIC(12, 2) NOT NULL DEFAULT 200,
      service_fee NUMERIC(12, 2) NOT NULL DEFAULT 300,
      total_price NUMERIC(12, 2) NOT NULL,
      guests_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('paid', 'pending', 'refunded')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (check_out > check_in)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
      rating NUMERIC(2, 1) NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      photos JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_sample BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL;
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS is_sample BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE UNIQUE INDEX IF NOT EXISTS reviews_booking_id_unique_idx
      ON reviews(booking_id) WHERE booking_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS reviews_sample_listing_user_unique_idx
      ON reviews(listing_id, user_id) WHERE is_sample;
    CREATE INDEX IF NOT EXISTS reviews_listing_created_idx
      ON reviews(listing_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, listing_id)
    );

    CREATE INDEX IF NOT EXISTS listings_host_id_idx ON listings(host_id);
    CREATE INDEX IF NOT EXISTS listings_city_idx ON listings(city);
    CREATE INDEX IF NOT EXISTS bookings_listing_dates_idx ON bookings(listing_id, check_in, check_out);
    CREATE INDEX IF NOT EXISTS bookings_user_id_idx ON bookings(user_id);
  `);
};

export const withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
