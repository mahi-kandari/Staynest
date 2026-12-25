import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { initializeDatabase, pool } from '../config/db.js';
import { TRIP_FIT_DEMO_LISTINGS } from './tripFitDemoListings.js';
import { numericSql } from '../utils/reviewRatings.js';

const demoReviewers = [
  {
    name: 'Ananya Rao',
    email: 'ananya.rao@demo.invalid',
    rating: 5,
    categories: { cleanliness: 5, accuracy: 5, checkin: 5, communication: 5, location: 5, value: 4 },
    comment: 'We had a lovely stay. Check-in was smooth, the place was clean, and it felt easy to settle in. Would happily come back.',
  },
  {
    name: 'Kabir Malhotra',
    email: 'kabir.malhotra@demo.invalid',
    rating: 4,
    categories: { cleanliness: 4, accuracy: 4, checkin: 4, communication: 5, location: 4, value: 4 },
    comment: 'Good overall and the host was responsive. A couple of small things could be better, but they did not get in the way of a nice trip.',
  },
  {
    name: 'Meera Iyer',
    email: 'meera.iyer@demo.invalid',
    rating: 3,
    categories: { cleanliness: 3, accuracy: 3, checkin: 4, communication: 3, location: 4, value: 3 },
    comment: 'The stay had some real positives, though a few details were not quite what we expected. It worked for our short visit, but there is room to improve.',
  },
  {
    name: 'Arjun Desai',
    email: 'arjun.desai@demo.invalid',
    rating: 2,
    categories: { cleanliness: 2, accuracy: 2, checkin: 2, communication: 2, location: 3, value: 2 },
    comment: 'I wanted to like this place, but the experience was mixed. We had to follow up about a few issues, and I expected a bit more for the price.',
  },
];

const ensureDemoReviewers = async () => {
  const reviewerIds = [];
  for (const reviewer of demoReviewers) {
    const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [reviewer.email]);
    if (rows[0]) {
      reviewerIds.push(rows[0].id);
      continue;
    }

    const passwordHash = await bcrypt.hash(randomUUID(), 10);
    const id = randomUUID();
    await pool.query(
      `INSERT INTO users (id, name, email, password, role)
       VALUES ($1, $2, $3, $4, 'guest')`,
      [id, reviewer.name, reviewer.email, passwordHash]
    );
    reviewerIds.push(id);
  }
  return reviewerIds;
};

const seedDemoReviews = async () => {
  await initializeDatabase();
  const reviewerIds = await ensureDemoReviewers();
  const demoListingIds = TRIP_FIT_DEMO_LISTINGS.map(({ id }) => id);
  const { rows: listings } = await pool.query(
    `SELECT id FROM listings
     WHERE id = ANY($1::text[]) OR title = 'Staynest Demo Garden Villa'`,
    [demoListingIds]
  );

  for (const listing of listings) {
    for (const [index, reviewer] of demoReviewers.entries()) {
      await pool.query(
        `INSERT INTO reviews (
           id, listing_id, user_id, rating,
           cleanliness, accuracy, checkin, communication, location, value_rating,
           comment, photos, is_sample, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '[]'::jsonb, TRUE, NOW() - $12 * INTERVAL '1 day')
         ON CONFLICT (listing_id, user_id) WHERE is_sample DO UPDATE SET
           cleanliness = EXCLUDED.cleanliness,
           accuracy = EXCLUDED.accuracy,
           checkin = EXCLUDED.checkin,
           communication = EXCLUDED.communication,
           location = EXCLUDED.location,
           value_rating = EXCLUDED.value_rating`,
        [
          randomUUID(),
          listing.id,
          reviewerIds[index],
          reviewer.rating,
          reviewer.categories.cleanliness,
          reviewer.categories.accuracy,
          reviewer.categories.checkin,
          reviewer.categories.communication,
          reviewer.categories.location,
          reviewer.categories.value,
          reviewer.comment,
          index + 1,
        ]
      );
    }
  }

  await pool.query(
    `UPDATE listings l
     SET rating = COALESCE((
           SELECT ROUND(AVG(${numericSql('r.rating')}), 2) FROM reviews r WHERE r.listing_id = l.id
         ), 0),
         review_count = (
           SELECT COUNT(*)::INTEGER FROM reviews r WHERE r.listing_id = l.id
         )
     WHERE l.id = ANY($1::text[])`,
    [listings.map(({ id }) => id)]
  );
  console.log(`Seeded four clearly marked demo reviews for ${listings.length} demo listings.`);
};

seedDemoReviews()
  .catch((error) => {
    console.error('Demo review seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
