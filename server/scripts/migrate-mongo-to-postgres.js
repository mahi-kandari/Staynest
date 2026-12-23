import 'dotenv/config';
import mongoose from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeDatabase, pool, withTransaction } from '../src/config/db.js';
import { uploadLocalImage, uploadRemoteImage } from '../src/services/imageStorage.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const uploadsDirectory = path.resolve(scriptDirectory, '../uploads');
const sourceUri = process.env.MONGO_SOURCE_URI || process.env.MONGO_URI;

if (!sourceUri) throw new Error('Set MONGO_SOURCE_URI to the MongoDB database to migrate');

const idOf = (value) => value?.toString();
const dateOf = (value) => value ? new Date(value) : new Date();
const numberOf = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

const migratedImages = new Map();
const migrateImage = (image) => {
  if (typeof image !== 'string' || image.includes('res.cloudinary.com')) return Promise.resolve(image);
  if (migratedImages.has(image)) return migratedImages.get(image);
  const migration = (async () => {
    const publicId = `legacy-${createHash('sha256').update(image).digest('hex')}`;
    try {
      if (image.startsWith('/uploads/')) {
        const relativePath = decodeURIComponent(image.slice('/uploads/'.length));
        const absolutePath = path.resolve(uploadsDirectory, relativePath);
        if (!absolutePath.startsWith(`${uploadsDirectory}${path.sep}`)) {
          throw new Error(`Unsafe legacy image path encountered: ${image}`);
        }
        return await uploadLocalImage(absolutePath, publicId);
      }
      if (/^https?:\/\//i.test(image)) return await uploadRemoteImage(image, publicId);
      throw new Error(`Unsupported legacy image URL: ${image}`);
    } catch (error) {
      throw new Error(`Could not migrate ${image} to Cloudinary: ${error.message}`);
    }
  })();
  migratedImages.set(image, migration);
  return migration;
};

const migrate = async () => {
  await mongoose.connect(sourceUri);
  await initializeDatabase();
  const source = mongoose.connection.db;
  const [users, listings, bookings, reviews] = await Promise.all([
    source.collection('users').find({}).toArray(),
    source.collection('listings').find({}).toArray(),
    source.collection('bookings').find({}).toArray(),
    source.collection('reviews').find({}).toArray(),
  ]);
  const validListingIds = new Set(listings.map((listing) => idOf(listing._id)));
  const mappedListings = await Promise.all(listings.map(async (listing) => ({
    ...listing,
    images: await Promise.all((listing.images || []).map(migrateImage)),
  })));

  await withTransaction(async (client) => {
    for (const user of users) {
      await client.query(
        `INSERT INTO users (
          id, name, email, password, avatar, role, phone, bio, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (id) DO UPDATE SET
          name=EXCLUDED.name, email=EXCLUDED.email, password=EXCLUDED.password,
          avatar=EXCLUDED.avatar, role=EXCLUDED.role, phone=EXCLUDED.phone,
          bio=EXCLUDED.bio, updated_at=EXCLUDED.updated_at`,
        [
          idOf(user._id), user.name, user.email.toLowerCase(), user.password,
          user.avatar || '', user.role || 'guest', user.phone || '', user.bio || '',
          dateOf(user.createdAt), dateOf(user.updatedAt ?? user.createdAt),
        ]
      );
    }

    for (const listing of mappedListings) {
      await client.query(
        `INSERT INTO listings (
          id, title, description, category, property_type, address, city, state, country,
          price, cleaning_fee, service_fee, check_in_time, check_out_time, guests,
          bedrooms, beds, bathrooms, amenities, images, host_id, rating, review_count,
          created_at, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
          $19::jsonb,$20::jsonb,$21,$22,$23,$24,$25
        )
        ON CONFLICT (id) DO UPDATE SET
          title=EXCLUDED.title, description=EXCLUDED.description, category=EXCLUDED.category,
          property_type=EXCLUDED.property_type, address=EXCLUDED.address, city=EXCLUDED.city,
          state=EXCLUDED.state, country=EXCLUDED.country, price=EXCLUDED.price,
          cleaning_fee=EXCLUDED.cleaning_fee, service_fee=EXCLUDED.service_fee,
          check_in_time=EXCLUDED.check_in_time, check_out_time=EXCLUDED.check_out_time,
          guests=EXCLUDED.guests, bedrooms=EXCLUDED.bedrooms, beds=EXCLUDED.beds,
          bathrooms=EXCLUDED.bathrooms, amenities=EXCLUDED.amenities, images=EXCLUDED.images,
          host_id=EXCLUDED.host_id, rating=EXCLUDED.rating, review_count=EXCLUDED.review_count,
          updated_at=EXCLUDED.updated_at`,
        [
          idOf(listing._id), listing.title, listing.description, listing.category || 'Trending',
          listing.propertyType || 'Entire place', listing.location?.address || '',
          listing.location?.city, listing.location?.state || '', listing.location?.country,
          numberOf(listing.price), numberOf(listing.cleaningFee, 200),
          numberOf(listing.serviceFee, 300), listing.checkInTime || '14:00',
          listing.checkOutTime || '11:00', numberOf(listing.guests, 2),
          numberOf(listing.bedrooms, 1), numberOf(listing.beds, 1),
          numberOf(listing.bathrooms, 1), JSON.stringify(listing.amenities || []),
          JSON.stringify(listing.images || []), idOf(listing.host),
          numberOf(listing.rating), numberOf(listing.reviewCount),
          dateOf(listing.createdAt), dateOf(listing.updatedAt ?? listing.createdAt),
        ]
      );
    }

    for (const booking of bookings) {
      await client.query(
        `INSERT INTO bookings (
          id, listing_id, user_id, check_in, check_out, total_nights, nightly_price,
          cleaning_fee, service_fee, total_price, guests_count, status, payment_status,
          created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (id) DO UPDATE SET
          check_in=EXCLUDED.check_in, check_out=EXCLUDED.check_out,
          total_nights=EXCLUDED.total_nights, nightly_price=EXCLUDED.nightly_price,
          cleaning_fee=EXCLUDED.cleaning_fee, service_fee=EXCLUDED.service_fee,
          total_price=EXCLUDED.total_price, guests_count=EXCLUDED.guests_count,
          status=EXCLUDED.status, payment_status=EXCLUDED.payment_status,
          updated_at=EXCLUDED.updated_at`,
        [
          idOf(booking._id), idOf(booking.listing), idOf(booking.user),
          dateOf(booking.checkIn), dateOf(booking.checkOut),
          numberOf(booking.totalNights, 1), numberOf(booking.nightlyPrice),
          numberOf(booking.cleaningFee, 200), numberOf(booking.serviceFee, 300),
          numberOf(booking.totalPrice), numberOf(booking.guestsCount, 1),
          booking.status || 'confirmed', booking.paymentStatus || 'pending',
          dateOf(booking.createdAt), dateOf(booking.updatedAt ?? booking.createdAt),
        ]
      );
    }

    for (const review of reviews) {
      await client.query(
        `INSERT INTO reviews (id, listing_id, user_id, rating, comment, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET
           rating=EXCLUDED.rating, comment=EXCLUDED.comment, created_at=EXCLUDED.created_at`,
        [
          idOf(review._id), idOf(review.listing), idOf(review.user),
          numberOf(review.rating, 1), review.comment || '', dateOf(review.createdAt),
        ]
      );
    }

    for (const user of users) {
      for (const listingId of user.favoriteListings || []) {
        if (!validListingIds.has(idOf(listingId))) continue;
        await client.query(
          `INSERT INTO favorites (user_id, listing_id) VALUES ($1,$2)
           ON CONFLICT (user_id, listing_id) DO NOTHING`,
          [idOf(user._id), idOf(listingId)]
        );
      }
    }
  });

  console.log(`MongoDB migration complete: ${users.length} users, ${listings.length} listings, ${bookings.length} bookings, ${reviews.length} reviews.`);
};

migrate()
  .catch((error) => {
    console.error('MongoDB to PostgreSQL migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
    await pool.end();
  });
