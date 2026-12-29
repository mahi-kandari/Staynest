// Pure helpers for the listing detail page: booking maths, gallery
// layout, hosting duration, house-rules derivation and map lookup.
// Kept framework-free so they are unit-testable.

export const bookingTotals = ({ price, cleaningFee = 0, serviceFee = 0, checkIn, checkOut, rooms = 1 } = {}) => {
  const nightly = Number(price) || 0;
  const start = checkIn ? new Date(`${checkIn}T00:00:00`) : null;
  const end = checkOut ? new Date(`${checkOut}T00:00:00`) : null;
  const nights = start && end && !Number.isNaN(start) && !Number.isNaN(end)
    ? Math.round((end - start) / 86400000)
    : 0;
  if (nights <= 0) {
    return { nights: 0, subtotal: 0, cleaningFee: 0, serviceFee: 0, total: 0, hasDates: false };
  }
  const cleaning = Math.max(0, Number(cleaningFee) || 0);
  const service = Math.max(0, Number(serviceFee) || 0);
  const roomCount = Math.max(1, Math.round(Number(rooms) || 1));
  const subtotal = nightly * nights * roomCount;
  return {
    nights,
    subtotal,
    cleaningFee: cleaning,
    serviceFee: service,
    total: subtotal + cleaning + service,
    hasDates: true,
  };
};

// Desktop mosaic: 1 large + up to 4 small. Returns how many small
// cells to render so 1-4 photo listings never show empty cells.
export const galleryLayout = (photoCount) => {
  const count = Math.max(0, Number(photoCount) || 0);
  return {
    hero: count > 0,
    small: Math.min(4, Math.max(0, count - 1)),
    showAll: count > 1,
  };
};

export const hostingDuration = (since, now = new Date()) => {
  if (!since) return null;
  const start = new Date(since);
  if (Number.isNaN(start)) return null;
  const months = Math.max(
    0,
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth())
      - (now.getDate() < start.getDate() ? 1 : 0),
  );
  if (months < 1) return 'New host';
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} hosting`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} hosting`;
};

// Legacy rows (Mongo-migrated listings, TEXT columns from older
// schemas) can deliver amenities/images as a JSON string instead of
// an array. Every consumer must go through this instead of assuming
// an array — `(amenities || []).some(...)` on a string crashed the
// whole listing page to a blank screen while the homepage loaded.
export const toStringArray = (value, { commaSplit = false } = {}) => {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim());
  }
  if (typeof value !== 'string' || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return toStringArray(parsed);
    } catch { /* fall through to plain-string handling */ }
  }
  // Amenities were sometimes stored comma-separated; image URLs must
  // never be comma-split (CDN transform URLs contain commas).
  if (commaSplit) return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
  return [trimmed];
};

const hasAmenity = (amenities, pattern) => (
  toStringArray(amenities, { commaSplit: true }).some((a) => pattern.test(a))
);

const asString = (value, fallback = '') => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
};

const asNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

// "14:00" / "14:00:00" -> "14:00"; anything else (Date, number,
// "2 PM", null) -> the supplied default, never a crash in formatTime.
export const normaliseTime = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return fallback;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
};

// Coerce whatever the API sent into the exact shape the detail page
// renders, so a legacy/partial row can never blank the screen.
export const normaliseListing = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawLocation = raw.location;
  const location = rawLocation && typeof rawLocation === 'object'
    ? {
      address: asString(rawLocation.address),
      city: asString(rawLocation.city ?? raw.city),
      state: asString(rawLocation.state ?? raw.state),
      country: asString(rawLocation.country ?? raw.country),
    }
    : {
      address: asString(raw.address),
      city: asString(typeof rawLocation === 'string' ? rawLocation : raw.city),
      state: asString(raw.state),
      country: asString(raw.country),
    };
  const rawHost = raw.host;
  const host = rawHost && typeof rawHost === 'object'
    ? {
      ...rawHost,
      _id: rawHost._id ?? rawHost.id ?? null,
      name: asString(rawHost.name, 'your host'),
      avatar: asString(rawHost.avatar),
      bio: asString(rawHost.bio),
    }
    : { _id: typeof rawHost === 'string' ? rawHost : null, name: 'your host', avatar: '', bio: '' };
  const hostReviews = (Array.isArray(raw.hostReviews) ? raw.hostReviews : [])
    .filter((review) => review && typeof review === 'object')
    .map((review, index) => ({
      ...review,
      _id: review._id ?? review.id ?? `host-review-${index}`,
      rating: asNumber(review.rating),
      comment: asString(review.comment),
      guest: {
        ...(review.guest && typeof review.guest === 'object' ? review.guest : {}),
        name: asString(review.guest?.name, 'Guest'),
      },
    }));
  return {
    ...raw,
    _id: raw._id ?? raw.id ?? null,
    title: asString(raw.title, 'Staynest stay'),
    description: asString(raw.description),
    category: asString(raw.category),
    propertyType: asString(raw.propertyType, 'Entire place'),
    location,
    price: asNumber(raw.price),
    cleaningFee: asNumber(raw.cleaningFee),
    serviceFee: asNumber(raw.serviceFee),
    checkInTime: normaliseTime(raw.checkInTime, '14:00'),
    checkOutTime: normaliseTime(raw.checkOutTime, '11:00'),
    guests: Math.max(1, Math.round(asNumber(raw.guests, 1)) || 1),
    bedrooms: asNumber(raw.bedrooms),
    totalRooms: Math.max(1, Math.round(asNumber(raw.totalRooms, 1)) || 1),
    beds: asNumber(raw.beds),
    bathrooms: asNumber(raw.bathrooms),
    amenities: toStringArray(raw.amenities, { commaSplit: true }),
    images: toStringArray(raw.images),
    host,
    hostReviews,
    rating: asNumber(raw.rating),
    reviewCount: asNumber(raw.reviewCount),
    cancellationPolicy: asString(raw.cancellationPolicy),
    houseRules: typeof raw.houseRules === 'string' && raw.houseRules.trim() ? raw.houseRules : null,
    latitude: raw.latitude == null ? null : asNumber(raw.latitude, null),
    longitude: raw.longitude == null ? null : asNumber(raw.longitude, null),
  };
};

// Standard rules derived only from real listing data. Anything the
// host wrote lives in houseRules and is shown verbatim as additional.
export const deriveHouseRules = (listing) => {
  const rules = [];
  if (listing?.guests) rules.push({ icon: 'guests', text: `Up to ${listing.guests} overnight guests` });
  const pets = hasAmenity(listing?.amenities, /pets allowed|pet-friendly/i);
  rules.push({ icon: 'pets', text: pets ? 'Pets welcome' : 'No pets' });
  const text = [
    typeof listing?.houseRules === 'string' ? listing.houseRules : '',
    typeof listing?.description === 'string' ? listing.description : '',
  ].join(' ');
  if (/no smoking|non-smoking/i.test(text)) {
    rules.push({ icon: 'smoking', text: 'No smoking', subtext: 'Including vaping and e-cigarettes' });
  }
  if (/no parties|no events/i.test(text)) {
    rules.push({ icon: 'parties', text: 'No parties or events' });
  }
  if (/quiet hours/i.test(text)) {
    const match = text.match(/quiet hours[^.\n]*/i);
    rules.push({ icon: 'quiet', text: 'Quiet hours', subtext: match ? match[0].replace(/quiet hours/i, '').trim() : '' });
  }
  return rules;
};

export const safetyDetails = (listing) => {
  const items = [];
  if (hasAmenity(listing?.amenities, /security camera|cctv/i)) items.push('Exterior security cameras on property');
  if (hasAmenity(listing?.amenities, /smoke alarm/i)) items.push('Smoke alarm');
  if (hasAmenity(listing?.amenities, /carbon monoxide/i)) items.push('Carbon monoxide alarm');
  if (hasAmenity(listing?.amenities, /fire extinguisher/i)) items.push('Fire extinguisher');
  if (hasAmenity(listing?.amenities, /first-aid/i)) items.push('First-aid kit');
  return items;
};

// Approximate city centres for the map when a listing has no stored
// coordinates. Area-level only — never a precise address pin.
export const CITY_COORDS = {
  morjim: [15.6297, 73.732], candolim: [15.518, 73.762], goa: [15.2993, 74.124],
  panaji: [15.4909, 73.8278], anjuna: [15.5736, 73.7407], baga: [15.5553, 73.7517],
  calangute: [15.5439, 73.7553], palolem: [15.01, 74.0232], arambol: [15.6865, 73.7044],
  kumarakom: [9.6175, 76.4301], alleppey: [9.4981, 76.3388], alappuzha: [9.4981, 76.3388],
  kochi: [9.9312, 76.2673], madikeri: [12.4244, 75.7382], jaipur: [26.9124, 75.7873],
  rishikesh: [30.0869, 78.2676], tapovan: [30.1264, 78.3256], manali: [32.2396, 77.1887],
  'old manali': [32.2553, 77.1775], udaipur: [24.5854, 73.7125], darjeeling: [27.041, 88.2663],
  mumbai: [19.076, 72.8777], gurugram: [28.4595, 77.0266], gurgaon: [28.4595, 77.0266],
  delhi: [28.6139, 77.209], 'new delhi': [28.6139, 77.209], lonavala: [18.7546, 73.4062],
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946], indiranagar: [12.9784, 77.6408],
  mukteshwar: [29.4727, 79.6467], varkala: [8.7379, 76.7163],
  pondicherry: [11.9416, 79.8083], puducherry: [11.9416, 79.8083], puri: [19.8135, 85.8312],
  gokarna: [14.5479, 74.3188], haldwani: [29.2183, 79.513], kaladungi: [29.27, 79.32],
  nainital: [29.3919, 79.4542], dehradun: [30.3165, 78.0322], mussoorie: [30.4598, 78.0644],
  haridwar: [29.9457, 78.1642], shimla: [31.1048, 77.1734], dharamshala: [32.219, 76.3234],
  kasol: [32.01, 77.315], bir: [32.037, 76.721], varanasi: [25.3176, 82.9739],
  agra: [27.1767, 78.0081], jodhpur: [26.2389, 73.0243], jaisalmer: [26.9157, 70.9083],
  pushkar: [26.4899, 74.5511], amritsar: [31.634, 74.8723], chandigarh: [30.7333, 76.7794],
  lucknow: [26.8467, 80.9462], kolkata: [22.5726, 88.3639], chennai: [13.0827, 80.2707],
  hyderabad: [17.385, 78.4867], pune: [18.5204, 73.8567], ahmedabad: [23.0225, 72.5714],
  indore: [22.7196, 75.8577], bhopal: [23.2599, 77.4126], coimbatore: [11.0168, 76.9558],
  mysuru: [12.2958, 76.6394], mysore: [12.2958, 76.6394], ooty: [11.4102, 76.695],
  kodaikanal: [10.2381, 77.4892], munnar: [10.0889, 77.0595], wayanad: [11.6854, 76.132],
  shillong: [25.5788, 91.8933], guwahati: [26.1445, 91.7362], gangtok: [27.3389, 88.6065],
  leh: [34.1526, 77.5771], srinagar: [34.0837, 74.7973], khajuraho: [24.8318, 79.9199],
  hampi: [15.335, 76.46], mahabalipuram: [12.6269, 80.1927], aurangabad: [19.8762, 75.3433],
  nashik: [19.9975, 73.7898], surat: [21.1702, 72.8311], vadodara: [22.3072, 73.1812],
  kathmandu: [27.7172, 85.324],
};

const roundApprox = (value) => Math.round(value * 100) / 100;

export const listingCoords = (listing) => {
  const lat = Number(listing?.latitude);
  const lng = Number(listing?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    // Hosts pin the exact spot; guests only ever see the approximate
    // area (rounded to ~1 km) until they book.
    return { lat: roundApprox(lat), lng: roundApprox(lng), approximate: true, source: 'host-pin' };
  }
  const location = listing?.location && typeof listing.location === 'object'
    ? listing.location
    : { city: typeof listing?.location === 'string' ? listing.location : listing?.city };
  const city = String(location.city || '').trim().toLowerCase();
  if (CITY_COORDS[city]) {
    const [cityLat, cityLng] = CITY_COORDS[city];
    return { lat: cityLat, lng: cityLng, approximate: true, source: 'city' };
  }
  const haystack = [location.address, location.city, location.state, listing?.address, listing?.state]
    .filter((value) => typeof value === 'string').join(', ').toLowerCase();
  const key = Object.keys(CITY_COORDS)
    .sort((a, b) => b.length - a.length)
    .find((name) => new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(haystack));
  if (!key) return null;
  const [foundLat, foundLng] = CITY_COORDS[key];
  return { lat: foundLat, lng: foundLng, approximate: true, source: 'city' };
};

export const osmEmbedUrl = ({ lat, lng }, span = 0.12) => {
  const bbox = [lng - span, lat - span / 1.6, lng + span, lat + span / 1.6]
    .map((value) => value.toFixed(5))
    .join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}`;
};
