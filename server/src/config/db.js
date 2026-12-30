import 'dotenv/config';
import pg from 'pg';
import { getPostgresSslConfig } from './postgresSsl.js';
import { brandCleanupStatements } from '../utils/brandText.js';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  // Warn, don't crash at import: the server must still boot so
  // /api/health can report the problem instead of a proxy 502.
  console.warn(
    'WARNING: DATABASE_URL is not set in server/.env; database '
    + 'requests will fail until it is configured.',
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: getPostgresSslConfig(),
  // Bounded pool: a burst of requests queues briefly instead of
  // exhausting the database's connection limit (Neon free tier).
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

// Idle-client errors (database restart, network drop) must be logged,
// not crash the process as an unhandled pool 'error' event.
pool.on('error', (error) => {
  console.error('Unexpected idle database client error:', error.message);
});

// Split a multi-statement migration script into individual
// statements (respecting $$ bodies and string literals) so each can
// run best-effort: one legacy-row/constraint failure must warn and
// continue, never stop the server from booting and serving listings.
export const splitSqlStatements = (script) => {
  const statements = [];
  let current = '';
  let inDollar = false;
  let inSingle = false;
  for (let i = 0; i < script.length; i += 1) {
    const ch = script[i];
    const next = script[i + 1] || '';
    if (!inSingle && ch === '$' && next === '$') {
      inDollar = !inDollar;
      current += '$$';
      i += 1;
      continue;
    }
    if (!inDollar && ch === "'") {
      if (inSingle && next === "'") { current += "''"; i += 1; continue; }
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (ch === ';' && !inDollar && !inSingle) {
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
};

const runBestEffort = async (label, sql, params) => {
  try {
    await pool.query(sql, params);
    return true;
  } catch (error) {
    console.warn(`Migration step skipped (${label}): ${error.message}`);
    return false;
  }
};

export const initializeDatabase = async () => {
  // One probe first: if the database is unreachable, skip migrations
  // entirely instead of timing out on every statement before listen.
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    console.warn(
      'Database unreachable; skipping migrations and starting API '
      + `anyway (/api/health will report status): ${error.message}`,
    );
    return;
  }
  const migrationScript = `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'host', 'admin')),
      phone TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      languages TEXT NOT NULL DEFAULT '',
      work TEXT NOT NULL DEFAULT '',
      host_verified BOOLEAN NOT NULL DEFAULT FALSE,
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
      total_rooms INTEGER NOT NULL DEFAULT 1 CHECK (total_rooms >= 1),
      bedrooms INTEGER NOT NULL DEFAULT 1,
      beds INTEGER NOT NULL DEFAULT 1,
      bathrooms NUMERIC(4, 1) NOT NULL DEFAULT 1,
      amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
      images JSONB NOT NULL DEFAULT '[]'::jsonb,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      cancellation_policy TEXT,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      house_rules TEXT,
      deleted_at TIMESTAMPTZ,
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
      rooms_booked INTEGER NOT NULL DEFAULT 1 CHECK (rooms_booked >= 1),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'checked_in', 'cancelled', 'completed')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('paid', 'pending', 'refunded')),
      cancellation_policy TEXT,
      check_in_time TEXT,
      check_out_time TEXT,
      cancelled_by TEXT,
      cancelled_by_role TEXT,
      cancelled_at TIMESTAMPTZ,
      host_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
      refund_amount NUMERIC(12, 2),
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
      cleanliness NUMERIC(2, 1) CHECK (cleanliness BETWEEN 1 AND 5),
      accuracy NUMERIC(2, 1) CHECK (accuracy BETWEEN 1 AND 5),
      checkin NUMERIC(2, 1) CHECK (checkin BETWEEN 1 AND 5),
      communication NUMERIC(2, 1) CHECK (communication BETWEEN 1 AND 5),
      location NUMERIC(2, 1) CHECK (location BETWEEN 1 AND 5),
      value_rating NUMERIC(2, 1) CHECK (value_rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      photos JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_sample BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS host_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS location TEXT NOT NULL DEFAULT '';
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS languages TEXT NOT NULL DEFAULT '';
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS work TEXT NOT NULL DEFAULT '';
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS cancellation_policy TEXT;
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS house_rules TEXT;
    -- Soft delete: listings are archived, never hard-deleted via the
    -- API, so bookings/reviews/messages history survives removal.
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
    -- Hotel inventory: identical rooms per listing (1 = entire place).
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS total_rooms INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS rooms_booked INTEGER NOT NULL DEFAULT 1;
    -- Admin panel: account suspension, featured listings, audit log.
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
    ALTER TABLE listings
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS admin_actions (
      id TEXT PRIMARY KEY,
      admin_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS admin_actions_created_idx
      ON admin_actions(created_at DESC);
    CREATE INDEX IF NOT EXISTS listings_active_created_idx
      ON listings(created_at DESC) WHERE deleted_at IS NULL;
    -- Booking-time snapshots (policy + stay times the guest booked
    -- under) and the cancellation audit trail.
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS cancellation_policy TEXT;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS check_in_time TEXT;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS check_out_time TEXT;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS cancelled_by_role TEXT;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS host_cancelled BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS refund_amount NUMERIC(12, 2);
    -- Clamp legacy negative fees so the CHECKs below can install.
    UPDATE listings SET cleaning_fee = 0 WHERE cleaning_fee < 0;
    UPDATE listings SET service_fee = 0 WHERE service_fee < 0;
    -- Fees can never be negative. NOT VALID fallback: if legacy rows
    -- already violate the check, still enforce it for new writes
    -- instead of failing startup.
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'listings_cleaning_fee_nonneg') THEN
        BEGIN
          ALTER TABLE listings ADD CONSTRAINT listings_cleaning_fee_nonneg CHECK (cleaning_fee >= 0);
        EXCEPTION WHEN OTHERS THEN
          ALTER TABLE listings ADD CONSTRAINT listings_cleaning_fee_nonneg CHECK (cleaning_fee >= 0) NOT VALID;
        END;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'listings_service_fee_nonneg') THEN
        BEGIN
          ALTER TABLE listings ADD CONSTRAINT listings_service_fee_nonneg CHECK (service_fee >= 0);
        EXCEPTION WHEN OTHERS THEN
          ALTER TABLE listings ADD CONSTRAINT listings_service_fee_nonneg CHECK (service_fee >= 0) NOT VALID;
        END;
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS messages_host_created_idx ON messages(host_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS messages_listing_created_idx ON messages(listing_id, created_at DESC);
    -- Two-way messaging: every message has an explicit recipient
    -- (host replies go to the guest) and a read timestamp for ticks
    -- and unread badges. Legacy guest->host rows backfill to the host.
    ALTER TABLE messages
      ADD COLUMN IF NOT EXISTS recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE messages
      ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
    UPDATE messages SET recipient_id = host_id WHERE recipient_id IS NULL;
    CREATE INDEX IF NOT EXISTS messages_recipient_unread_idx
      ON messages(recipient_id, read_at, created_at DESC);
    CREATE INDEX IF NOT EXISTS messages_thread_idx
      ON messages(listing_id, sender_id, recipient_id, created_at);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'message',
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS notifications_user_created_idx
      ON notifications(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
      ON notifications(user_id, is_read, created_at DESC);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL;
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS is_sample BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS cleanliness NUMERIC(2, 1) CHECK (cleanliness BETWEEN 1 AND 5);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS accuracy NUMERIC(2, 1) CHECK (accuracy BETWEEN 1 AND 5);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS checkin NUMERIC(2, 1) CHECK (checkin BETWEEN 1 AND 5);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS communication NUMERIC(2, 1) CHECK (communication BETWEEN 1 AND 5);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS location NUMERIC(2, 1) CHECK (location BETWEEN 1 AND 5);
    ALTER TABLE reviews
      ADD COLUMN IF NOT EXISTS value_rating NUMERIC(2, 1) CHECK (value_rating BETWEEN 1 AND 5);
    CREATE UNIQUE INDEX IF NOT EXISTS reviews_booking_id_unique_idx
      ON reviews(booking_id) WHERE booking_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS reviews_sample_listing_user_unique_idx
      ON reviews(listing_id, user_id) WHERE is_sample;
    CREATE INDEX IF NOT EXISTS reviews_listing_created_idx
      ON reviews(listing_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS host_reviews (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating NUMERIC(2, 1) NOT NULL CHECK (rating BETWEEN 1 AND 5),
      communication NUMERIC(2, 1) CHECK (communication BETWEEN 1 AND 5),
      hospitality NUMERIC(2, 1) CHECK (hospitality BETWEEN 1 AND 5),
      accuracy NUMERIC(2, 1) CHECK (accuracy BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS host_reviews_host_created_idx
      ON host_reviews(host_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS host_reviews_listing_created_idx
      ON host_reviews(listing_id, created_at DESC);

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

    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checkin_reminder_sent_at TIMESTAMPTZ;
    -- Drop EVERY legacy status CHECK first (e.g. bookings_status_check_v2
    -- from an older schema, which excluded 'checked_in' and made
    -- check-in fail). Normalizing before dropping would itself violate
    -- that old constraint.
    DO $$
    DECLARE constraint_row RECORD;
    BEGIN
      FOR constraint_row IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'bookings'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%status%'
      LOOP
        EXECUTE format('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS %I', constraint_row.conname);
      END LOOP;
    END $$;
    -- Normalize legacy booking statuses BEFORE the CHECK constraint:
    -- old rows may hold 'pending'/'canceled'/'checked-in'/etc., which
    -- made ADD CONSTRAINT fail and crashed startup. Unknown values
    -- become confirmed for future stays, completed for past ones.
    UPDATE bookings SET status = CASE
      WHEN LOWER(BTRIM(COALESCE(status, ''))) IN ('confirmed', 'pending', 'paid', 'booked', 'active', 'reserved', 'upcoming') THEN 'confirmed'
      WHEN LOWER(BTRIM(COALESCE(status, ''))) IN ('cancelled', 'canceled', 'cancel') THEN 'cancelled'
      WHEN REPLACE(REPLACE(LOWER(BTRIM(COALESCE(status, ''))), '-', '_'), ' ', '_') IN ('checked_in', 'checkedin', 'check_in', 'in_house') THEN 'checked_in'
      WHEN REPLACE(REPLACE(LOWER(BTRIM(COALESCE(status, ''))), '-', '_'), ' ', '_') IN ('completed', 'complete', 'done', 'finished', 'checked_out', 'checkout') THEN 'completed'
      WHEN check_out > NOW() THEN 'confirmed'
      ELSE 'completed'
    END
    WHERE status IS NULL
       OR status NOT IN ('confirmed', 'checked_in', 'cancelled', 'completed');
    -- Check-in status for existing databases (constraint name is the
    -- Postgres default from the original CREATE TABLE).
    ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
      CHECK (status IN ('confirmed', 'checked_in', 'cancelled', 'completed'))
      NOT VALID;
    ALTER TABLE bookings VALIDATE CONSTRAINT bookings_status_check;
  `;
  let skipped = 0;
  for (const statement of splitSqlStatements(migrationScript)) {
    const label = statement.replace(/\s+/g, ' ').slice(0, 80);
    // eslint-disable-next-line no-await-in-loop
    if (!await runBestEffort(label, statement)) skipped += 1;
  }
  if (skipped > 0) {
    console.warn(
      `${skipped} migration step(s) skipped (see warnings above); `
      + 'server continues booting. Fix the legacy rows/constraints '
      + 'when convenient.',
    );
  }

  // Hotel inventory supersedes the old DB-level no-overlap exclusion
  // constraint: overlapping bookings are fine while rooms remain.
  // The transactional listing row lock in createBooking serialises
  // attempts, and its per-night occupancy check is the guard.
  try {
    await pool.query('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap');
  } catch (error) {
    console.warn('Could not drop bookings_no_overlap constraint:', error.message);
  }

  // Data migration: rewrite the pre-rename brand word to Staynest in
  // user-generated text (bios, listing copy, reviews, messages).
  // Idempotent — each statement only updates rows still matching.
  for (const { sql, params } of brandCleanupStatements()) {
    // eslint-disable-next-line no-await-in-loop
    await runBestEffort('brand text cleanup', sql, params);
  }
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
