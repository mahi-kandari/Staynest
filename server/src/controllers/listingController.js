import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { deleteImageByUrl, uploadImageBuffer } from '../services/imageStorage.js';
import { resolveCancellationPolicy, serializeHostReview, serializeListing, serializeUser } from '../utils/serializers.js';
import { createListingAndPromoteHost } from '../utils/hostPromotion.js';
import { parseCoordinatePair, PIN_REQUIRED_MESSAGE } from '../utils/coordinates.js';
import { sanitiseBrandText } from '../utils/brandText.js';
import { HOST_STATS_COLUMNS, hostStatsJoins } from '../utils/hostStats.js';
import { createNotificationSafe } from '../utils/notifications.js';

// Host stats come from utils/hostStats.js: host reviews when the host
// has any, otherwise their stay reviews, labelled via ratingSource.
const buildListingSelect = (extraColumns = '', extraJoins = '') => `
  SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar, u.host_verified AS host_verified,
         u.created_at AS host_created_at, u.phone AS host_phone, u.bio AS host_bio,
         ${HOST_STATS_COLUMNS}${extraColumns}
  FROM listings l JOIN users u ON u.id = l.host_id
  ${hostStatsJoins()}
  ${extraJoins}
`;
const listingSelect = buildListingSelect();

const isCloudinaryImage = (image) => {
  if (typeof image !== 'string') return false;
  try {
    const url = new URL(image);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
};

const listingImageFolder = (listingId) => `staynest/listings/${listingId}`;

const cleanupCloudinaryImages = async (urls, expectedFolder) => {
  const results = await Promise.allSettled(
    urls.map((url) => deleteImageByUrl(url, expectedFolder))
  );
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Cloudinary image cleanup failed:', result.reason.message);
    } else if (result.value === false) {
      console.warn('Skipped Cloudinary image cleanup for an asset outside the listing-owned folder.');
    }
  }
};

const parseArray = (value, label) => {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') throw new Error(`${label} must be a list`);
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
};

const cleanHouseRules = (value) => (
  typeof value === 'string' && value.trim() ? sanitiseBrandText(value.trim()).slice(0, 4000) : null
);

const uploadedImageUrls = async (files = [], folder) => {
  const uploaded = [];
  try {
    for (const file of files) {
      uploaded.push(await uploadImageBuffer(file.buffer, folder));
    }
    return uploaded.map((image) => image.url);
  } catch (error) {
    await cleanupCloudinaryImages(uploaded.map((image) => image.url), folder);
    throw error;
  }
};

export const getListings = async (req, res) => {
  try {
    const { category, search, minPrice, maxPrice, guests, propertyType, checkIn, checkOut } = req.query;
    const conditions = [];
    const values = [];
    const addValue = (value) => {
      values.push(value);
      return `$${values.length}`;
    };

    if (category && category !== 'All') {
      const parameter = addValue(category);
      if (category === 'Amazing Pools') {
        conditions.push(`(l.category = ${parameter} OR EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(l.amenities) amenity WHERE amenity ILIKE '%pool%'
        ))`);
      } else if (category === 'Mountain Cabins') {
        conditions.push(`(l.category = ${parameter} OR l.property_type IN ('Cabin', 'Cottage'))`);
      } else {
        conditions.push(`l.category = ${parameter}`);
      }
    }
    if (propertyType) conditions.push(`l.property_type = ${addValue(propertyType)}`);
    if (guests) conditions.push(`l.guests >= ${addValue(Number(guests))}`);
    if (minPrice) conditions.push(`l.price >= ${addValue(Number(minPrice))}`);
    if (maxPrice) conditions.push(`l.price <= ${addValue(Number(maxPrice))}`);
    if (search) {
      const parameter = addValue(`%${search}%`);
      conditions.push(`(l.title ILIKE ${parameter} OR l.city ILIKE ${parameter}
        OR l.state ILIKE ${parameter} OR l.country ILIKE ${parameter}
        OR l.address ILIKE ${parameter} OR l.description ILIKE ${parameter})`);
    }
    if (checkIn && checkOut) {
      // Hide only when some night in the range is fully booked
      // (rooms occupied >= total_rooms); hotels with a free room stay.
      const outParam = addValue(new Date(checkOut));
      const inParam = addValue(new Date(checkIn));
      conditions.push(`NOT EXISTS (
        SELECT 1
        FROM generate_series(
          date_trunc('day', ${inParam}::timestamptz),
          date_trunc('day', ${outParam}::timestamptz) - INTERVAL '1 day',
          INTERVAL '1 day'
        ) AS night
        WHERE (
          SELECT COALESCE(SUM(b.rooms_booked), 0) FROM bookings b
          WHERE b.listing_id = l.id
            AND b.status IN ('confirmed', 'checked_in', 'completed')
            AND b.check_in < night + INTERVAL '1 day'
            AND b.check_out > night
        ) >= l.total_rooms
      )`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(`${listingSelect} ${where} ORDER BY l.created_at DESC`, values);
    res.json({ success: true, count: rows.length, data: rows.map(serializeListing) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getListingById = async (req, res) => {
  try {
    const { rows } = await pool.query(`${listingSelect} WHERE l.id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Listing not found' });
    const { rows: hostReviewRows } = await pool.query(
      `SELECT hr.*, u.name AS guest_name, u.avatar AS guest_avatar,
              l.title AS listing_title
       FROM host_reviews hr
       JOIN users u ON u.id = hr.guest_id
       JOIN listings l ON l.id = hr.listing_id
       WHERE hr.host_id = $1
       ORDER BY hr.created_at DESC
       LIMIT 20`,
      [rows[0].host_id]
    );
    res.json({
      success: true,
      data: { ...serializeListing(rows[0]), hostReviews: hostReviewRows.map(serializeHostReview) },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createListing = async (req, res) => {
  let uploadedUrls = [];
  const listingId = randomUUID();
  const imageFolder = listingImageFolder(listingId);
  try {
    const {
      title, description, category, propertyType, address, city, state, country, price,
      guests, bedrooms, beds, bathrooms, totalRooms, checkInTime, checkOutTime, cancellationPolicy,
      houseRules, latitude, longitude,
    } = req.body;
    const amenities = parseArray(req.body.amenities, 'Amenities') ?? ['Wifi', 'Kitchen', 'Free parking'];
    const submittedImages = parseArray(req.body.images, 'Images') ?? [];
    if (!Array.isArray(submittedImages) || submittedImages.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Upload listing photos as files; existing image URLs cannot be attached to a new listing.',
      });
    }
    // Validate everything before uploading photos or touching the DB:
    // a failed attempt must not promote a guest to host.
    if (!title?.trim() || !description?.trim() || !city?.trim() || !country?.trim()
      || !Number.isFinite(Number(price)) || Number(price) <= 0) {
      return res.status(400).json({ success: false, message: 'Please provide valid listing details and price' });
    }
    const coordinates = parseCoordinatePair(latitude, longitude);
    if (!coordinates) {
      return res.status(400).json({ success: false, message: PIN_REQUIRED_MESSAGE });
    }
    const photoCount = req.files?.length ?? 0;
    if (photoCount < 3 || photoCount > 6) {
      return res.status(400).json({ success: false, message: 'Please provide between 3 and 6 images for your property' });
    }

    uploadedUrls = await uploadedImageUrls(req.files, imageFolder);
    const images = uploadedUrls;

    // Listing insert + guest->host promotion in one transaction:
    // either both land or neither does. The JWT only carries the user
    // id and `protect` reloads the role from the DB, so no fresh token
    // is needed — the updated user in the response lets the client
    // refresh its role immediately without a relogin.
    const { listing, user, promoted } = await withTransaction((client) => (
      createListingAndPromoteHost(client, {
        userId: req.user.id,
        insertListing: async (tx) => {
          const { rows } = await tx.query(
            `INSERT INTO listings (
              id, title, description, category, property_type, address, city, state, country,
              price, cleaning_fee, service_fee, check_in_time, check_out_time, guests,
              bedrooms, beds, bathrooms, total_rooms, amenities, images, host_id, cancellation_policy,
              house_rules, latitude, longitude
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,200,300,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
            RETURNING *`,
            [
              listingId, sanitiseBrandText(title.trim()), sanitiseBrandText(description), category || 'Trending', propertyType || 'Entire place',
              sanitiseBrandText(address || ''), city.trim(), state || '', country.trim(), Number(price),
              checkInTime || '14:00', checkOutTime || '11:00', Number(guests) || 1,
              Number(bedrooms) || 1, Number(beds) || 1, Number(bathrooms) || 1,
              Math.min(100, Math.max(1, Math.round(Number(totalRooms) || 1))),
              JSON.stringify(amenities), JSON.stringify(images), req.user.id,
              resolveCancellationPolicy(cancellationPolicy),
              cleanHouseRules(houseRules),
              coordinates.latitude,
              coordinates.longitude,
            ]
          );
          const { rows: hydrated } = await tx.query(`${listingSelect} WHERE l.id = $1`, [rows[0].id]);
          return hydrated[0];
        },
      })
    ));
    const published = serializeListing(listing);
    await createNotificationSafe(pool, promoted
      ? {
        userId: req.user.id,
        type: 'host_promoted',
        title: "You're now a Staynest host",
        body: `${published.title} is live and guests can book it.`,
        link: `/listings/${published._id}`,
      }
      : {
        userId: req.user.id,
        type: 'listing_published',
        title: 'Your listing is live',
        body: `${published.title} is now visible to guests.`,
        link: `/listings/${published._id}`,
      });
    res.status(201).json({
      success: true,
      data: published,
      user: serializeUser(user),
      promotedToHost: promoted,
    });
  } catch (error) {
    await cleanupCloudinaryImages(uploadedUrls, imageFolder);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateListing = async (req, res) => {
  let uploadedUrls = [];
  try {
    const { rows: existingRows } = await pool.query('SELECT * FROM listings WHERE id = $1', [req.params.id]);
    const listing = existingRows[0];
    if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
    if (listing.host_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to update this listing' });
    }

    const currentImages = Array.isArray(listing.images) ? listing.images : [];
    const requestedImages = parseArray(req.body.images, 'Images') ?? currentImages;
    if (
      !Array.isArray(requestedImages)
      || !requestedImages.every((image) => (
        isCloudinaryImage(image) && currentImages.includes(image)
      ))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only photos already attached to this listing can be retained; upload new photos as files.',
      });
    }
    const coordinates = parseCoordinatePair(
      req.body.latitude !== undefined ? req.body.latitude : listing.latitude,
      req.body.longitude !== undefined ? req.body.longitude : listing.longitude,
    );
    if (!coordinates) {
      return res.status(400).json({ success: false, message: PIN_REQUIRED_MESSAGE });
    }
    const imageFolder = listingImageFolder(listing.id);
    uploadedUrls = await uploadedImageUrls(req.files, imageFolder);
    const images = [...requestedImages, ...uploadedUrls];
    if (images.length < 3 || images.length > 6) {
      await cleanupCloudinaryImages(uploadedUrls, imageFolder);
      return res.status(400).json({ success: false, message: 'A listing must have between 3 and 6 images' });
    }

    const fields = {
      title: ['title', sanitiseBrandText],
      description: ['description', sanitiseBrandText],
      category: ['category', (value) => value],
      propertyType: ['property_type', (value) => value],
      address: ['address', sanitiseBrandText],
      city: ['city', (value) => value],
      state: ['state', (value) => value],
      country: ['country', (value) => value],
      price: ['price', Number],
      guests: ['guests', Number],
      bedrooms: ['bedrooms', Number],
      beds: ['beds', Number],
      bathrooms: ['bathrooms', Number],
      totalRooms: ['total_rooms', (value) => Math.min(100, Math.max(1, Math.round(Number(value) || 1)))],
      checkInTime: ['check_in_time', (value) => value],
      checkOutTime: ['check_out_time', (value) => value],
      cleaningFee: ['cleaning_fee', Number],
      serviceFee: ['service_fee', Number],
      cancellationPolicy: ['cancellation_policy', resolveCancellationPolicy],
      houseRules: ['house_rules', cleanHouseRules],
    };
    const updates = [];
    const values = [];
    for (const [key, [column, convert]] of Object.entries(fields)) {
      if (req.body[key] !== undefined) {
        values.push(convert(req.body[key]));
        updates.push(`${column} = $${values.length}`);
      }
    }
    values.push(coordinates.latitude);
    updates.push(`latitude = $${values.length}`);
    values.push(coordinates.longitude);
    updates.push(`longitude = $${values.length}`);
    const amenities = parseArray(req.body.amenities, 'Amenities');
    if (amenities !== undefined) {
      values.push(JSON.stringify(amenities));
      updates.push(`amenities = $${values.length}::jsonb`);
    }
    values.push(JSON.stringify(images));
    updates.push(`images = $${values.length}::jsonb`);
    updates.push('updated_at = NOW()');
    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE listings SET ${updates.join(', ')} WHERE id = $${values.length} RETURNING id`,
      values
    );
    const { rows: updated } = await pool.query(`${listingSelect} WHERE l.id = $1`, [rows[0].id]);
    const removedImages = (listing.images ?? []).filter((url) => !images.includes(url));
    await cleanupCloudinaryImages(removedImages, imageFolder);
    res.json({ success: true, data: serializeListing(updated[0]) });
  } catch (error) {
    await cleanupCloudinaryImages(uploadedUrls, listingImageFolder(req.params.id));
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteListing = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, host_id, images FROM listings WHERE id = $1', [req.params.id]);
    const listing = rows[0];
    if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
    if (listing.host_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this listing' });
    }
    await withTransaction(async (client) => {
      await client.query("UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE listing_id = $1", [listing.id]);
      await client.query('DELETE FROM listings WHERE id = $1', [listing.id]);
    });
    await cleanupCloudinaryImages(listing.images ?? [], listingImageFolder(listing.id));
    res.json({ success: true, message: 'Listing removed successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyListings = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `${buildListingSelect(
        ',\n         booking_stats.bookings_count',
        `LEFT JOIN LATERAL (
           SELECT COUNT(*) AS bookings_count FROM bookings b
           WHERE b.listing_id = l.id
             AND b.status IN ('confirmed', 'checked_in')
             AND b.check_out > NOW()
         ) booking_stats ON TRUE`,
      )}
       WHERE l.host_id = $1 ORDER BY l.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows.map(serializeListing) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
