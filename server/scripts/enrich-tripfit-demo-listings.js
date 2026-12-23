import 'dotenv/config';
import { initializeDatabase, pool, withTransaction } from '../src/config/db.js';
import { TRIP_FIT_DEMO_LISTINGS } from '../src/seed/tripFitDemoListings.js';

const normalizeAmenity = (amenity) => {
  const value = amenity.trim();
  const key = value.toLowerCase();
  if (['wifi', 'wi-fi', 'high-speed wi-fi'].includes(key)) return 'Wi-Fi';
  if (['workspace', 'work space'].includes(key)) return 'Dedicated workspace';
  return value;
};

const mergeAmenities = (currentAmenities, additions, removals = []) => {
  if (!Array.isArray(currentAmenities)) {
    throw new Error('A demo listing has invalid amenity data; no updates were applied.');
  }
  const removed = new Set(removals.map((amenity) => amenity.toLowerCase()));
  const unique = new Map();
  for (const amenity of [...currentAmenities, ...additions]) {
    if (typeof amenity !== 'string' || !amenity.trim()) continue;
    const normalized = normalizeAmenity(amenity);
    if (removed.has(normalized.toLowerCase())) continue;
    unique.set(normalized.toLowerCase(), normalized);
  }
  return [...unique.values()];
};

const updateDemoListings = async () => {
  await initializeDatabase();
  await withTransaction(async (client) => {
    const ids = TRIP_FIT_DEMO_LISTINGS.map((listing) => listing.id);
    const { rows } = await client.query(
      'SELECT id, title, amenities FROM listings WHERE id = ANY($1::text[]) FOR UPDATE',
      [ids]
    );
    if (rows.length !== TRIP_FIT_DEMO_LISTINGS.length) {
      const found = new Set(rows.map((row) => row.id));
      const missing = ids.filter((id) => !found.has(id));
      throw new Error(`Expected all demo listings; ${missing.length} fixture record(s) were not found.`);
    }

    const currentById = new Map(rows.map((row) => [row.id, row]));
    for (const fixture of TRIP_FIT_DEMO_LISTINGS) {
      const current = currentById.get(fixture.id);
      if (current.title !== fixture.expectedTitle && current.title !== fixture.title) {
        throw new Error(`Demo listing ${fixture.id} has an unexpected title; no updates were applied.`);
      }

      const amenities = mergeAmenities(current.amenities, fixture.amenities, fixture.removeAmenities);
      await client.query(
        `UPDATE listings
         SET title = $2,
             city = COALESCE($3, city),
             price = COALESCE($4, price),
             description = $5,
             amenities = $6::jsonb,
             updated_at = NOW()
         WHERE id = $1`,
        [
          fixture.id,
          fixture.title || current.title,
          fixture.city || null,
          fixture.price || null,
          fixture.description,
          JSON.stringify(amenities),
        ]
      );
    }
  });
  console.log(`Updated ${TRIP_FIT_DEMO_LISTINGS.length} demo listings for Trip Fit.`);
};

updateDemoListings()
  .catch((error) => {
    console.error('Demo listing update failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
