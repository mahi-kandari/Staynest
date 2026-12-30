import { selectHostStats } from './hostStats.js';
import { bookingDisplayStatus } from './bookingLock.js';

// Shown whenever a listing has no policy of its own, so guests
// always see clear cancellation terms before booking.
export const DEFAULT_CANCELLATION_POLICY =
  'Free cancellation for 48 hours after booking; 50% refund up to 5 days before check-in.';

// Hosts pick one of these at listing creation (same texts the seed
// rotates); anything else falls back to the default policy.
export const CANCELLATION_POLICY_OPTIONS = [
  DEFAULT_CANCELLATION_POLICY,
  'Flexible: full refund up to 24 hours before check-in; after that, the first night is non-refundable.',
  'Moderate: full refund up to 5 days before check-in; 50% refund after that until check-in day.',
];

export const resolveCancellationPolicy = (value) => (
  CANCELLATION_POLICY_OPTIONS.includes(value) ? value : DEFAULT_CANCELLATION_POLICY
);

// Legacy rows (Mongo-migrated, older TEXT columns) can hold
// amenities/images/photos as a JSON string instead of JSONB arrays.
// Always emit real arrays so no client code can crash on `.some` /
// `.map` of a string.
export const parseJsonArray = (value, { commaSplit = false } = {}) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* fall through */ }
  }
  if (commaSplit) return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
  return [trimmed];
};

export const serializeUser = (user, { includeFavorites = false } = {}) => {
  if (!user) return null;
  const result = {
    _id: user.id ?? user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    phone: user.phone ?? '',
    bio: user.bio ?? '',
    location: user.location ?? '',
    languages: user.languages ?? '',
    work: user.work ?? '',
    hostVerified: Boolean(user.host_verified ?? user.hostVerified),
    createdAt: user.created_at ?? user.createdAt,
  };
  if (includeFavorites) result.favoriteListings = parseJsonArray(user.favorite_listings);
  return result;
};

// Public profile (GET /api/users/:id). Anyone may view it, so it must
// never carry private fields: email and phone are included only when
// the viewer is the profile owner (isSelf), and the password hash is
// never selected in the first place. Stats use the same host/stay
// review selection as listing host cards.
export const serializePublicProfile = (row, { isSelf = false } = {}) => {
  if (!row) return null;
  const hasRawStats = [row.host_review_count, row.stay_reviews_count]
    .some((value) => value !== undefined && value !== null);
  const stats = hasRawStats
    ? selectHostStats({
      hostReviewCount: row.host_review_count,
      hostRating: row.host_review_rating,
      stayReviewCount: row.stay_reviews_count,
      stayRating: row.stay_rating,
    })
    : {
      reviewsCount: Number(row.host_reviews_count) || 0,
      rating: row.host_rating === null || row.host_rating === undefined
        ? null
        : Number(row.host_rating),
      ratingSource: row.host_rating_source || 'listing',
    };
  const sub = (value) => (value === null || value === undefined ? null : Number(value));
  const profile = {
    _id: row.id ?? row._id,
    name: row.name,
    role: row.role,
    avatar: row.avatar ?? '',
    bio: row.bio ?? '',
    location: row.location ?? '',
    languages: row.languages ?? '',
    work: row.work ?? '',
    hostVerified: Boolean(row.host_verified ?? row.hostVerified),
    createdAt: row.created_at ?? row.createdAt,
    listingsCount: Number(row.listings_count) || 0,
    reviewsCount: stats.reviewsCount,
    rating: stats.rating,
    ratingSource: stats.ratingSource,
    hostReviewsCount: Number(row.host_review_count) || 0,
    stayReviewsCount: Number(row.stay_reviews_count) || 0,
    communication: sub(row.host_communication),
    hospitality: sub(row.host_hospitality),
    accuracy: sub(row.host_accuracy),
    isSelf: Boolean(isSelf),
  };
  if (isSelf) {
    profile.email = row.email;
    profile.phone = row.phone ?? '';
  }
  return profile;
};

// Public listing payloads must not pinpoint a home: coordinates are
// rounded to 2 decimal places (~1 km) and the street address is
// withheld. The `address` field is kept for client compatibility but
// carries only the city-level value. Callers serving a party to a
// booking (or the listing owner) may opt into exactLocation.
export const roundCoordinate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
};

export const publicAddress = (row) => [row.city, row.state, row.country]
  .map((part) => (typeof part === 'string' ? part.trim() : part))
  .filter(Boolean)
  .join(', ');

export const serializeListing = (row, { exactLocation = false } = {}) => {
  if (!row) return null;
  const listing = {
    _id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    propertyType: row.property_type,
    location: {
      address: exactLocation ? row.address : publicAddress(row),
      city: row.city,
      state: row.state,
      country: row.country,
    },
    price: Number(row.price),
    cleaningFee: Number(row.cleaning_fee),
    serviceFee: Number(row.service_fee),
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
    guests: row.guests,
    bedrooms: row.bedrooms,
    totalRooms: Math.max(1, Math.round(Number(row.total_rooms) || 1)),
    beds: row.beds,
    bathrooms: Number(row.bathrooms),
    amenities: parseJsonArray(row.amenities, { commaSplit: true }),
    images: parseJsonArray(row.images),
    host: row.host_id,
    rating: Number(row.rating),
    reviewCount: row.review_count,
    cancellationPolicy: typeof row.cancellation_policy === 'string' && row.cancellation_policy.trim()
      ? row.cancellation_policy
      : DEFAULT_CANCELLATION_POLICY,
    latitude: exactLocation
      ? (row.latitude === null || row.latitude === undefined ? null : Number(row.latitude))
      : roundCoordinate(row.latitude),
    longitude: exactLocation
      ? (row.longitude === null || row.longitude === undefined ? null : Number(row.longitude))
      : roundCoordinate(row.longitude),
    houseRules: typeof row.house_rules === 'string' && row.house_rules.trim() ? row.house_rules : null,
    hostVerified: Boolean(row.host_verified),
    featured: Boolean(row.is_featured),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (row.host_name) {
    // When the query returned the raw host/stay counts, recompute the
    // effective stats here as a safety net: a host-review count of 0
    // must fall back to stay reviews, never mask them.
    const hasRawStats = [row.host_review_count, row.stay_reviews_count]
      .some((value) => value !== undefined && value !== null);
    const selectedStats = hasRawStats
      ? selectHostStats({
        hostReviewCount: row.host_review_count,
        hostRating: row.host_review_rating,
        stayReviewCount: row.stay_reviews_count,
        stayRating: row.stay_rating,
      })
      : null;
    // Host email/phone are never part of a listing payload, even if
    // a query selected them: guests contact hosts via messaging.
    listing.host = {
      _id: row.host_id,
      name: row.host_name,
      avatar: row.host_avatar,
      verified: Boolean(row.host_verified),
      ...(row.host_created_at && { createdAt: row.host_created_at, since: row.host_created_at }),
      ...(selectedStats
        ? {
          reviewsCount: selectedStats.reviewsCount,
          ...(selectedStats.rating !== null && { rating: selectedStats.rating }),
          ratingSource: selectedStats.ratingSource,
        }
        : {
          ...(row.host_reviews_count !== undefined && row.host_reviews_count !== null && { reviewsCount: Number(row.host_reviews_count) || 0 }),
          ...(row.host_rating !== undefined && row.host_rating !== null && { rating: Number(row.host_rating) }),
          ...(row.host_rating_source && { ratingSource: row.host_rating_source }),
        }),
      ...(row.host_review_count !== undefined && row.host_review_count !== null && { hostReviewsCount: Number(row.host_review_count) || 0 }),
      ...(row.host_review_rating !== undefined && row.host_review_rating !== null && { hostRating: Number(row.host_review_rating) }),
      ...(row.stay_reviews_count !== undefined && row.stay_reviews_count !== null && { stayReviewsCount: Number(row.stay_reviews_count) || 0 }),
      ...(row.stay_rating !== undefined && row.stay_rating !== null && { stayRating: Number(row.stay_rating) }),
      ...(row.host_communication !== undefined && row.host_communication !== null && { communication: Number(row.host_communication) }),
      ...(row.host_hospitality !== undefined && row.host_hospitality !== null && { hospitality: Number(row.host_hospitality) }),
      ...(row.host_accuracy !== undefined && row.host_accuracy !== null && { accuracy: Number(row.host_accuracy) }),
      ...(row.host_bio !== undefined && { bio: row.host_bio }),
    };
  }
  if (row.bookings_count !== undefined) listing.bookingsCount = Number(row.bookings_count);
  return listing;
};

export const serializeBooking = (row) => {
  if (!row) return null;
  const booking = {
    _id: row.id,
    listing: row.listing_id,
    user: row.user_id,
    checkIn: row.check_in,
    checkOut: row.check_out,
    totalNights: row.total_nights,
    nightlyPrice: Number(row.nightly_price),
    cleaningFee: Number(row.cleaning_fee),
    serviceFee: Number(row.service_fee),
    totalPrice: Number(row.total_price),
    guestsCount: row.guests_count,
    roomsBooked: Math.max(1, Math.round(Number(row.rooms_booked) || 1)),
    status: row.status,
    displayStatus: bookingDisplayStatus(row),
    paymentStatus: row.payment_status,
    hasReview: Boolean(row.has_review),
    hasHostReview: Boolean(row.has_host_review),
    // Completed means check-in was recorded and checkout passed (or
    // the stored status is completed); a confirmed no-show past
    // checkout is not a completed stay.
    isCompleted: Boolean(row.is_completed) || row.status === 'completed',
    // Booking-time snapshots and cancellation audit (batch B).
    cancellationPolicy: row.cancellation_policy ?? row.listing_cancellation_policy ?? null,
    checkInTime: row.check_in_time ?? row.listing_check_in_time ?? null,
    checkOutTime: row.check_out_time ?? row.listing_check_out_time ?? null,
    cancelledBy: row.cancelled_by ?? null,
    cancelledByRole: row.cancelled_by_role ?? null,
    cancelledAt: row.cancelled_at ?? null,
    hostCancelled: Boolean(row.host_cancelled),
    refundAmount: row.refund_amount === null || row.refund_amount === undefined
      ? null
      : Number(row.refund_amount),
    checkedInAt: row.checked_in_at ?? null,
    createdAt: row.created_at,
  };
  if (row.listing_title) {
    // A booking payload only reaches its guest/host, who need the
    // exact address and pin to complete the stay.
    booking.listing = {
      ...serializeListing({
        ...row,
        id: row.listing_id,
        title: row.listing_title,
        description: row.listing_description,
        category: row.listing_category,
        property_type: row.listing_property_type,
        address: row.listing_address,
        city: row.listing_city,
        state: row.listing_state,
        country: row.listing_country,
        price: row.listing_price,
        cleaning_fee: row.listing_cleaning_fee,
        service_fee: row.listing_service_fee,
        check_in_time: row.listing_check_in_time,
        check_out_time: row.listing_check_out_time,
        guests: row.listing_guests,
        bedrooms: row.listing_bedrooms,
        total_rooms: row.listing_total_rooms,
        beds: row.listing_beds,
        bathrooms: row.listing_bathrooms,
        amenities: row.listing_amenities,
        images: row.listing_images,
        host_id: row.listing_host_id,
        rating: row.listing_rating,
        review_count: row.listing_review_count,
        host_name: row.listing_host_name,
        host_avatar: row.listing_host_avatar,
        host_verified: row.listing_host_verified,
        host_created_at: row.listing_host_created_at,
        host_bio: row.listing_host_bio,
        cancellation_policy: row.listing_cancellation_policy,
        latitude: row.listing_latitude,
        longitude: row.listing_longitude,
        house_rules: row.listing_house_rules,
      }, { exactLocation: true }),
      isArchived: Boolean(row.listing_deleted_at),
    };
  }
  if (row.guest_name) {
    booking.user = {
      _id: row.user_id,
      name: row.guest_name,
      email: row.guest_email,
      avatar: row.guest_avatar,
    };
  }
  return booking;
};

export const serializeReview = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    rating: Number(row.rating),
    cleanliness: row.cleanliness == null ? null : Number(row.cleanliness),
    accuracy: row.accuracy == null ? null : Number(row.accuracy),
    checkin: row.checkin == null ? null : Number(row.checkin),
    communication: row.communication == null ? null : Number(row.communication),
    location: row.location == null ? null : Number(row.location),
    value: row.value_rating == null ? null : Number(row.value_rating),
    comment: row.comment ?? '',
    photos: parseJsonArray(row.photos),
    isSample: Boolean(row.is_sample),
    ...(row.listing_title && { listingTitle: row.listing_title }),
    ...(row.listing_id && { listingId: row.listing_id }),
    createdAt: row.created_at,
    guest: {
      _id: row.user_id ?? null,
      name: row.guest_name || 'Guest',
      avatar: row.guest_avatar || '',
      createdAt: row.guest_created_at ?? null,
    },
  };
};

export const serializeMessage = (row) => {
  if (!row) return null;
  const recipientId = row.recipient_id ?? row.host_id ?? null;
  return {
    _id: row.id,
    listing: row.listing_title
      ? {
        _id: row.listing_id,
        title: row.listing_title,
        city: row.listing_city ?? null,
        image: row.listing_image ?? null,
      }
      : row.listing_id,
    sender: row.sender_name
      ? { _id: row.sender_id, name: row.sender_name, avatar: row.sender_avatar ?? '' }
      : row.sender_id,
    recipient: row.recipient_name
      ? { _id: recipientId, name: row.recipient_name, avatar: row.recipient_avatar ?? '' }
      : recipientId,
    host: row.host_id,
    body: row.body,
    readAt: row.read_at ?? null,
    createdAt: row.created_at,
  };
};

export const serializeConversation = (row) => {
  if (!row) return null;
  return {
    listing: {
      _id: row.listing_id,
      title: row.listing_title,
      city: row.listing_city ?? null,
      image: row.listing_image ?? null,
    },
    otherUser: {
      _id: row.other_user_id,
      name: row.other_user_name || 'Staynest user',
      avatar: row.other_user_avatar ?? '',
    },
    lastMessage: {
      _id: row.last_message_id,
      body: row.last_message_body,
      senderId: row.last_message_sender_id,
      readAt: row.last_message_read_at ?? null,
      createdAt: row.last_message_at,
    },
    unreadCount: Number(row.unread_count) || 0,
  };
};

export const serializeHostReview = (row) => {
  if (!row) return null;
  const sub = (value) => (value === null || value === undefined ? null : Number(value));
  return {
    _id: row.id,
    bookingId: row.booking_id,
    listingId: row.listing_id,
    hostId: row.host_id,
    rating: Number(row.rating),
    communication: sub(row.communication),
    hospitality: sub(row.hospitality),
    accuracy: sub(row.accuracy),
    comment: row.comment ?? '',
    createdAt: row.created_at,
    guest: {
      _id: row.guest_id ?? null,
      name: row.guest_name || 'Guest',
      avatar: row.guest_avatar || '',
    },
    ...(row.listing_title && { listingTitle: row.listing_title }),
  };
};
