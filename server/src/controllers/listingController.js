import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { deleteImageByUrl, uploadImageBuffer } from '../services/imageStorage.js';
import { serializeListing } from '../utils/serializers.js';

const listingSelect = `
  SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar,
         u.created_at AS host_created_at, u.phone AS host_phone, u.bio AS host_bio
  FROM listings l JOIN users u ON u.id = l.host_id
`;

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
        OR l.country ILIKE ${parameter} OR l.address ILIKE ${parameter}
        OR l.description ILIKE ${parameter})`);
    }
    if (checkIn && checkOut) {
      conditions.push(`NOT EXISTS (
        SELECT 1 FROM bookings b WHERE b.listing_id = l.id AND b.status = 'confirmed'
        AND b.check_in < ${addValue(new Date(checkOut))} AND b.check_out > ${addValue(new Date(checkIn))}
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
    res.json({ success: true, data: serializeListing(rows[0]) });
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
      guests, bedrooms, beds, bathrooms, checkInTime, checkOutTime,
    } = req.body;
    const amenities = parseArray(req.body.amenities, 'Amenities') ?? ['Wifi', 'Kitchen', 'Free parking'];
    const submittedImages = parseArray(req.body.images, 'Images') ?? [];
    if (!Array.isArray(submittedImages) || submittedImages.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Upload listing photos as files; existing image URLs cannot be attached to a new listing.',
      });
    }
    uploadedUrls = await uploadedImageUrls(req.files, imageFolder);
    const images = uploadedUrls;

    if (images.length < 3 || images.length > 6) {
      await cleanupCloudinaryImages(uploadedUrls, imageFolder);
      return res.status(400).json({ success: false, message: 'Please provide between 3 and 6 images for your property' });
    }
    if (!title || !description || !city || !country || !Number.isFinite(Number(price)) || Number(price) <= 0) {
      await cleanupCloudinaryImages(uploadedUrls, imageFolder);
      return res.status(400).json({ success: false, message: 'Please provide valid listing details and price' });
    }

    const { rows } = await pool.query(
      `INSERT INTO listings (
        id, title, description, category, property_type, address, city, state, country,
        price, cleaning_fee, service_fee, check_in_time, check_out_time, guests,
        bedrooms, beds, bathrooms, amenities, images, host_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,200,300,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING *`,
      [
        listingId, title.trim(), description, category || 'Trending', propertyType || 'Entire place',
        address || '', city.trim(), state || '', country.trim(), Number(price),
        checkInTime || '14:00', checkOutTime || '11:00', Number(guests) || 1,
        Number(bedrooms) || 1, Number(beds) || 1, Number(bathrooms) || 1,
        JSON.stringify(amenities), JSON.stringify(images), req.user.id,
      ]
    );
    const { rows: hydrated } = await pool.query(`${listingSelect} WHERE l.id = $1`, [rows[0].id]);
    res.status(201).json({ success: true, data: serializeListing(hydrated[0]) });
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
    const imageFolder = listingImageFolder(listing.id);
    uploadedUrls = await uploadedImageUrls(req.files, imageFolder);
    const images = [...requestedImages, ...uploadedUrls];
    if (images.length < 3 || images.length > 6) {
      await cleanupCloudinaryImages(uploadedUrls, imageFolder);
      return res.status(400).json({ success: false, message: 'A listing must have between 3 and 6 images' });
    }

    const fields = {
      title: ['title', (value) => value],
      description: ['description', (value) => value],
      category: ['category', (value) => value],
      propertyType: ['property_type', (value) => value],
      address: ['address', (value) => value],
      city: ['city', (value) => value],
      state: ['state', (value) => value],
      country: ['country', (value) => value],
      price: ['price', Number],
      guests: ['guests', Number],
      bedrooms: ['bedrooms', Number],
      beds: ['beds', Number],
      bathrooms: ['bathrooms', Number],
      checkInTime: ['check_in_time', (value) => value],
      checkOutTime: ['check_out_time', (value) => value],
      cleaningFee: ['cleaning_fee', Number],
      serviceFee: ['service_fee', Number],
    };
    const updates = [];
    const values = [];
    for (const [key, [column, convert]] of Object.entries(fields)) {
      if (req.body[key] !== undefined) {
        values.push(convert(req.body[key]));
        updates.push(`${column} = $${values.length}`);
      }
    }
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
      `SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar,
              u.created_at AS host_created_at, u.phone AS host_phone, u.bio AS host_bio,
              booking_stats.bookings_count
       FROM listings l JOIN users u ON u.id = l.host_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS bookings_count FROM bookings b
         WHERE b.listing_id = l.id
           AND b.status = 'confirmed'
           AND b.check_out > NOW()
       ) booking_stats ON TRUE
       WHERE l.host_id = $1 ORDER BY l.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows.map(serializeListing) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
