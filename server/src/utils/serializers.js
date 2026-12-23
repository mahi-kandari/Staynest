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
    createdAt: user.created_at ?? user.createdAt,
  };
  if (includeFavorites) result.favoriteListings = user.favorite_listings ?? [];
  return result;
};

export const serializeListing = (row) => {
  if (!row) return null;
  const listing = {
    _id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    propertyType: row.property_type,
    location: {
      address: row.address,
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
    beds: row.beds,
    bathrooms: Number(row.bathrooms),
    amenities: row.amenities ?? [],
    images: row.images ?? [],
    host: row.host_id,
    rating: Number(row.rating),
    reviewCount: row.review_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (row.host_name) {
    listing.host = {
      _id: row.host_id,
      name: row.host_name,
      email: row.host_email,
      avatar: row.host_avatar,
      ...(row.host_created_at && { createdAt: row.host_created_at }),
      ...(row.host_phone !== undefined && { phone: row.host_phone }),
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
    status: row.status,
    paymentStatus: row.payment_status,
    hasReview: Boolean(row.has_review),
    isCompleted: Boolean(row.is_completed),
    createdAt: row.created_at,
  };
  if (row.listing_title) {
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
        beds: row.listing_beds,
        bathrooms: row.listing_bathrooms,
        amenities: row.listing_amenities,
        images: row.listing_images,
        host_id: row.listing_host_id,
        rating: row.listing_rating,
        review_count: row.listing_review_count,
        host_name: row.listing_host_name,
        host_email: row.listing_host_email,
        host_avatar: row.listing_host_avatar,
      }),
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
    comment: row.comment ?? '',
    photos: row.photos ?? [],
    isSample: Boolean(row.is_sample),
    createdAt: row.created_at,
    guest: {
      name: row.guest_name || 'Guest',
      avatar: row.guest_avatar || '',
    },
  };
};
