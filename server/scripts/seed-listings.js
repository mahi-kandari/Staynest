/**
 * Seed curated Staynest listings (idempotent, upsert by exact title).
 *
 * Usage:
 *   node scripts/seed-listings.js --dry-run   # print the plan; no DB, no uploads
 *   npm run seed:listings                     # real run (needs DATABASE_URL)
 *
 * Environment:
 *   DATABASE_URL          required for a real run.
 *   CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET
 *                         optional. When all three are present, images are
 *                         uploaded to Cloudinary (matching local files under
 *                         server/uploads/ first, otherwise the Unsplash URL).
 *                         When absent, the Unsplash URL is stored directly.
 *
 * Host: listings are owned by a dedicated curated host,
 * 'Staynest Curated Host' <host@staynest.example>, ensured by email on each
 * run. This is intentionally separate from the demo host in src/seed/seed.js
 * (host@example.com) so curated inventory is easy to identify and remove.
 * The host password below is a clearly-labelled DEMO password, hashed with
 * bcrypt like seed.js does; it must be changed or the account removed before
 * any real production use.
 *
 * Trip Fit note: keyword scoring matches description + amenities, so each
 * listing only mentions features it actually has. A few listings deliberately
 * lack wifi/workspace/step-free access/pool (e.g. the Whispering Woods forest
 * cabin, the stairs-only Royal Amber heritage hotel) so ranking differentiates.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DRY_RUN = process.argv.includes('--dry-run');

const CURATED_HOST = {
  name: 'Staynest Curated Host',
  email: 'host@staynest.example',
  // DEMO password only — change or remove this account in real production.
  password: 'staynest-demo-host-password',
  bio: 'Curated stays across India, hand-picked by the Staynest team.',
};

// Cancellation policies rotate across the curated listings so guests
// see real, varied terms instead of one boilerplate line.
const CANCELLATION_POLICIES = [
  'Free cancellation for 48 hours after booking; 50% refund up to 5 days before check-in.',
  'Flexible: full refund up to 24 hours before check-in; after that, the first night is non-refundable.',
  'Moderate: full refund up to 5 days before check-in; 50% refund after that until check-in day.',
];
const cancellationPolicyFor = (index) => CANCELLATION_POLICIES[index % CANCELLATION_POLICIES.length];


// Approximate city-centre coordinates for the "Where you'll be" map.
// Deliberately area-level, never a precise address pin.
const CITY_COORDS = {
  Morjim: [15.6297, 73.7320], Kumarakom: [9.6175, 76.4301], Madikeri: [12.4244, 75.7382],
  Jaipur: [26.9124, 75.7873], Rishikesh: [30.0869, 78.2676], Alleppey: [9.4981, 76.3388],
  Manali: [32.2396, 77.1887], Udaipur: [24.5854, 73.7125], Darjeeling: [27.0410, 88.2663],
  Candolim: [15.5180, 73.7620], Mumbai: [19.0760, 72.8777], Gurugram: [28.4595, 77.0266],
  Lonavala: [18.7546, 73.4062], Bengaluru: [12.9716, 77.5946], Mukteshwar: [29.4727, 79.6467],
};
const coordsFor = (listing) => CITY_COORDS[listing.city] || [null, null];
// Sample host-written rules, varied per listing and consistent with
// each listing's real amenities (pets only where pets are allowed).
const houseRulesFor = (listing, index) => {
  const pets = listing.amenities.some((a) => /pets allowed|pet-friendly/i.test(a));
  const lines = [
    `Up to ${listing.guests} overnight guests.`,
    pets ? 'Pets are welcome — please keep them off the beds.' : 'No pets, please.',
    'No smoking inside the home.',
    'No parties or events.',
    index % 3 === 0
      ? 'Quiet hours after 10:00 pm — neighbours are close by.'
      : 'Please treat the place with care and respect, as you would your own home.',
  ];
  return lines.join('\n');
};

const unsplash = (photoId) => `https://images.unsplash.com/photo-${photoId}?w=1200&q=80`;

// Secondary images rotate through this small pool of interior shots.
const SECONDARY_IMAGES = [
  '1600607687939-ce8a6c25118c',
  '1600607687920-4e2a09cf159d',
  '1600566753086-00f18fb6b3ea',
  '1493809842364-78817add7ffb',
  '1445019980597-93fa8acb246c',
  '1571896349842-33c89424de2d',
].map(unsplash);

// Titles/descriptions/amenities adapted from src/seed/tripFitDemoListings.js.
// `imageKeywords` are matched against filenames under server/uploads/.
const LISTINGS = [
  {
    title: 'Casa Solana – Private Beach House',
    description:
      'A private beach house a short stroll from Morjim beach, with open-air living, a plunge pool, a shaded garden and direct beach access. High-speed internet and a dedicated workspace make longer work-from-Goa stays easy, and the step-free entrance leads to a ground-floor bedroom and a family room. There is a full kitchen, air conditioning in every bedroom, free parking inside the gate, and pets are allowed. Late checkout is available on request.',
    category: 'Beachfront',
    propertyType: 'Entire villa',
    address: 'Morjim Beach Road, Morjim',
    city: 'Morjim',
    state: 'Goa',
    price: 9500,
    cleaningFee: 800,
    serviceFee: 950,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 8,
    bedrooms: 4,
    beds: 5,
    bathrooms: 3,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Step-free entrance', 'Ground-floor bedroom', 'Family room', 'Kitchen', 'Private pool', 'Free parking', 'Air conditioning', 'Pets allowed', 'Beach access', 'Late checkout', 'Garden'],
    imageKeywords: ['casa-solana', 'morjim'],
    primaryImage: unsplash('1499793983690-e29da59ef1c2'),
  },
  {
    title: 'Coconut Grove – Traditional Kerala Homestay',
    description:
      'A Kerala-style beachfront homestay in Kumarakom surrounded by coconut trees and a quiet garden, with beach access near the backwaters. Home-cooked breakfast is included, bicycles are available to borrow, and guests can use the equipped kitchen. The step-free entrance opens to a ground-floor bedroom and a family room, with wifi, air conditioning and free parking on site. Pets are allowed, and late checkout is available on request.',
    category: 'Beach Houses',
    propertyType: 'Entire home',
    address: 'Kumarakom Beach Road, Kumarakom',
    city: 'Kumarakom',
    state: 'Kerala',
    price: 2200,
    cleaningFee: 200,
    serviceFee: 220,
    checkInTime: '12:00',
    checkOutTime: '11:00',
    guests: 5,
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    amenities: ['Wi-Fi', 'Step-free entrance', 'Ground-floor bedroom', 'Family room', 'Kitchen', 'Quiet garden', 'Air conditioning', 'Free parking', 'Beach access', 'Pets allowed', 'Late checkout', 'Breakfast', 'Bicycle rental'],
    imageKeywords: ['coconut-grove', 'kumarakom'],
    primaryImage: unsplash('1568605114967-8130f3a36994'),
  },
  {
    title: 'Coffee Estate Hideaway – Plantation Cottage',
    description:
      'A quiet plantation cottage in Madikeri looking over coffee-estate slopes, with a fireplace, a private balcony and misty morning views. Wifi and a dedicated workspace suit slow work trips, and there is kitchen access for simple meals. Free parking is available by the cottage, and pets are allowed on the estate trails.',
    category: 'Countryside',
    propertyType: 'Entire cottage',
    address: 'Galibeedu Road, Madikeri',
    city: 'Madikeri',
    state: 'Karnataka',
    price: 4200,
    cleaningFee: 350,
    serviceFee: 420,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    amenities: ['Wi-Fi', 'Dedicated workspace', 'Quiet room', 'Kitchen', 'Free parking', 'Pets allowed', 'Fireplace', 'Balcony', 'Breakfast'],
    imageKeywords: ['coffee-estate', 'madikeri'],
    primaryImage: unsplash('1470770841072-f978cf4d019e'),
  },
  {
    title: 'Desert Bloom – Royal Courtyard Villa',
    description:
      'A courtyard villa in Jaipur with a private pool, a quiet garden and outdoor dining under string lights. The family room and ground-floor bedroom sit off a step-free entrance, and a dedicated workspace with high-speed internet handles mixed work-and-holiday trips. A full kitchen, air conditioning throughout and free parking complete the stay.',
    category: 'Villas',
    propertyType: 'Entire villa',
    address: 'Civil Lines, Jaipur',
    city: 'Jaipur',
    state: 'Rajasthan',
    price: 7800,
    cleaningFee: 700,
    serviceFee: 780,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 8,
    bedrooms: 4,
    beds: 5,
    bathrooms: 4,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Step-free entrance', 'Ground-floor bedroom', 'Family room', 'Kitchen', 'Private pool', 'Free parking', 'Air conditioning', 'Quiet garden', 'Outdoor dining'],
    imageKeywords: ['desert-bloom'],
    primaryImage: unsplash('1512917774080-9991f1c4c750'),
  },
  {
    title: 'Ganga Serenity Wellness Hotel',
    description:
      'A riverside wellness hotel in Tapovan, Rishikesh, built around yoga, meditation and vegetarian dining. Guest floors have elevator access from a step-free entrance, and quiet rooms and a family suite can be requested. Wifi is available throughout, and rooms have air conditioning and river-facing balconies.',
    category: 'Trending',
    propertyType: 'Hotel room',
    address: 'Tapovan, Rishikesh',
    city: 'Rishikesh',
    state: 'Uttarakhand',
    price: 3600,
    cleaningFee: 0,
    serviceFee: 360,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 3,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Elevator', 'Step-free entrance', 'Family suite', 'Quiet room', 'Air conditioning', 'Yoga deck', 'Restaurant', 'River views', 'Breakfast'],
    imageKeywords: ['ganga-serenity', 'tapovan'],
    primaryImage: unsplash('1544161515-4ab6ce6db874'),
  },
  {
    title: 'Green Lagoon Resort',
    description:
      'A beachfront backwater resort in Alleppey with beach access, a large outdoor pool, garden paths, houseboat jetty and on-site dining. Elevator access and step-free common areas make moving around easy, and family suites sleep four comfortably. Rooms include wifi and air conditioning, there is free parking for guests arriving by road, pets are allowed, and late checkout is available on request.',
    category: 'Beachfront',
    propertyType: 'Hotel room',
    address: 'Punnamada Beach Road, Alleppey',
    city: 'Alleppey',
    state: 'Kerala',
    price: 6400,
    cleaningFee: 0,
    serviceFee: 640,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Elevator', 'Step-free entrance', 'Family suite', 'Pool', 'Air conditioning', 'Free parking', 'Beach access', 'Pets allowed', 'Late checkout', 'Restaurant', 'Garden'],
    imageKeywords: ['green-lagoon', 'alleppey'],
    primaryImage: unsplash('1520250497591-112f2f40a3f4'),
  },
  {
    title: 'Himalayan Vista Retreat',
    description:
      'A mountain-view resort in Old Manali with a restaurant, room service, indoor games and panoramic Himalayan views from most rooms. Wifi covers the property, heating keeps rooms warm through winter, and free parking is available on site. Solang Valley and the Old Manali cafes are a short drive away.',
    category: 'Mountains',
    propertyType: 'Hotel room',
    address: 'Old Manali Road, Manali',
    city: 'Manali',
    state: 'Himachal Pradesh',
    price: 3900,
    cleaningFee: 0,
    serviceFee: 390,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 3,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Free parking', 'Heating', 'Restaurant', 'Room service', 'Indoor games', 'Mountain views'],
    imageKeywords: ['himalayan-vista'],
    primaryImage: unsplash('1464822759023-fed622ff2c3b'),
  },
  {
    title: 'Lakefront Aura – Heritage City Apartment',
    description:
      'A heritage-inspired apartment in Udaipur with a private terrace, old-city views and an equipped kitchen. A dedicated workspace with high-speed internet, elevator access and a step-free entrance support work stays and easier access, and the family room sleeps four. Air conditioning and wifi run throughout the apartment.',
    category: 'Heritage',
    propertyType: 'Entire apartment',
    address: 'Lal Ghat, Udaipur',
    city: 'Udaipur',
    state: 'Rajasthan',
    price: 4600,
    cleaningFee: 400,
    serviceFee: 460,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Elevator', 'Step-free entrance', 'Family room', 'Kitchen', 'Air conditioning', 'Terrace', 'Lake views'],
    imageKeywords: ['lakefront-aura'],
    primaryImage: unsplash('1502672260266-1c1ef2d93688'),
  },
  {
    title: 'Misty Hills Grand Resort',
    description:
      'A hill resort in Darjeeling with tea-garden views, a tea lounge, room service and quiet garden seating above the clouds. Family rooms sleep four, wifi is available in rooms and public areas, and free parking is provided for guests. Tiger Hill sunrise trips can be arranged at the front desk.',
    category: 'Mountains',
    propertyType: 'Hotel room',
    address: 'Gandhi Road, Darjeeling',
    city: 'Darjeeling',
    state: 'West Bengal',
    price: 5200,
    cleaningFee: 0,
    serviceFee: 520,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Family room', 'Quiet garden', 'Free parking', 'Tea lounge', 'Room service', 'Heating', 'Mountain views'],
    imageKeywords: ['misty-hills', 'darjeeling'],
    primaryImage: unsplash('1470071459604-3b5ec3a7fe05'),
  },
  {
    title: 'Ocean Pearl Beach Resort',
    description:
      'A beachfront resort in Candolim with ocean-view rooms, a large pool and on-site dining a minute from the sand. Elevator access, family rooms and step-free routes through the main common areas are listed. Rooms include wifi and air conditioning, free parking is available for guests, and late checkout is available on request.',
    category: 'Beachfront',
    propertyType: 'Hotel room',
    address: 'Fort Aguada Road, Candolim',
    city: 'Candolim',
    state: 'Goa',
    price: 8900,
    cleaningFee: 0,
    serviceFee: 890,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Elevator', 'Step-free entrance', 'Family room', 'Pool', 'Air conditioning', 'Free parking', 'Beach access', 'Late checkout', 'Restaurant'],
    imageKeywords: ['ocean-pearl', 'candolim'],
    primaryImage: unsplash('1540541338287-41700207dee6'),
  },
  {
    title: 'Pinewood Haven – Mountain Cottage',
    description:
      'A quiet cottage in Manali with a fireplace, a mountain-facing balcony, heating and a garden of deodar trees. Wifi and a dedicated workspace make it a comfortable base for remote work, and the family room plus a full kitchen suit longer stays. Free parking is available at the gate, and pets are allowed.',
    category: 'Cabins',
    propertyType: 'Entire cottage',
    address: 'Shuru Village, Manali',
    city: 'Manali',
    state: 'Himachal Pradesh',
    price: 3400,
    cleaningFee: 300,
    serviceFee: 340,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 5,
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    amenities: ['Wi-Fi', 'Dedicated workspace', 'Family room', 'Quiet room', 'Kitchen', 'Free parking', 'Pets allowed', 'Fireplace', 'Heating', 'Balcony', 'Garden'],
    imageKeywords: ['pinewood'],
    primaryImage: unsplash('1518780664697-55e3ad937233'),
  },
  {
    title: 'Riverstone Retreat – Riverside Cabin',
    description:
      'A secluded riverside cabin near Rishikesh with a private deck, nature trails and quiet surroundings on the Ganga. Wifi and a dedicated work area keep you connected when you want to be, and the kitchen is set up for simple cooking. Free parking is available by the cabin, heating is provided in winter, and pets are allowed.',
    category: 'Cabins',
    propertyType: 'Entire cabin',
    address: 'Singtali, near Rishikesh',
    city: 'Rishikesh',
    state: 'Uttarakhand',
    price: 3100,
    cleaningFee: 250,
    serviceFee: 310,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 3,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'Dedicated workspace', 'Quiet room', 'Kitchen', 'Free parking', 'Pets allowed', 'Heating', 'River views', 'Garden'],
    imageKeywords: ['riverstone'],
    primaryImage: unsplash('1476514525535-07fb3b4ae5f1'),
  },
  {
    title: 'Royal Amber Palace Hotel',
    description:
      'A heritage-inspired Jaipur hotel with a pool, spa, restaurant and conference facilities, arranged around frescoed courtyards. The heritage wings are reached by a broad marble staircase, in keeping with the original palace layout. A dedicated workspace with high-speed internet, quiet rooms on request, air conditioning and free parking are available.',
    category: 'Heritage',
    propertyType: 'Hotel room',
    address: 'Bani Park, Jaipur',
    city: 'Jaipur',
    state: 'Rajasthan',
    price: 7200,
    cleaningFee: 0,
    serviceFee: 720,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 3,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Quiet room', 'Pool', 'Air conditioning', 'Free parking', 'Spa', 'Restaurant'],
    imageKeywords: ['royal-amber'],
    primaryImage: unsplash('1582719478250-c89cae4dc85b'),
  },
  {
    title: 'Skyline Grand Mumbai',
    description:
      'A business hotel in Bandra Kurla Complex with meeting rooms, a business centre and airport transfers. Rooms include high-speed internet, a dedicated workspace and air conditioning, and quiet rooms on higher floors can be requested. The BKC offices, Jio World Drive and the airport are all close by.',
    category: 'City',
    propertyType: 'Hotel room',
    address: 'Bandra Kurla Complex, Mumbai',
    city: 'Mumbai',
    state: 'Maharashtra',
    price: 9800,
    cleaningFee: 0,
    serviceFee: 980,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    guests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Quiet room', 'Air conditioning', 'Gym', 'Restaurant', 'Airport transfers'],
    imageKeywords: ['skyline-grand'],
    primaryImage: unsplash('1611892440504-42a792e24d32'),
  },
  {
    title: 'Skyline Luxe – Modern City Apartment',
    description:
      'A high-rise apartment in Gurugram with city views, a full kitchen and a dedicated workspace with high-speed internet. Elevator access and a step-free entrance serve the building, the family room sleeps four, and residents can use the shared pool. Air conditioning, free parking and wifi are included, and pets are allowed.',
    category: 'City',
    propertyType: 'Entire apartment',
    address: 'Golf Course Road, Gurugram',
    city: 'Gurugram',
    state: 'Haryana',
    price: 5600,
    cleaningFee: 500,
    serviceFee: 560,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 4,
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Elevator', 'Step-free entrance', 'Family room', 'Kitchen', 'Pool', 'Free parking', 'Air conditioning', 'Pets allowed', 'City views'],
    imageKeywords: ['skyline-luxe'],
    primaryImage: unsplash('1480714378408-67cf0d13bc1b'),
  },
  {
    title: 'Sahyadri Valley Family Villa',
    description:
      'A private villa in Lonavala with a pool, valley views, outdoor dining and a large quiet garden. It includes a dedicated workspace with high-speed internet, a family room and a ground-floor bedroom off a step-free entrance. A full kitchen, air conditioning, free parking and space for pets to run around make it an easy group base.',
    category: 'Villas',
    propertyType: 'Entire villa',
    address: 'Tungarli, Lonavala',
    city: 'Lonavala',
    state: 'Maharashtra',
    price: 14800,
    cleaningFee: 1200,
    serviceFee: 1200,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 10,
    bedrooms: 5,
    beds: 6,
    bathrooms: 5,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Step-free entrance', 'Ground-floor bedroom', 'Family room', 'Kitchen', 'Private pool', 'Free parking', 'Air conditioning', 'Quiet garden', 'Pets allowed', 'Valley views', 'Outdoor dining'],
    imageKeywords: ['sahyadri', 'lonavala'],
    primaryImage: unsplash('1584132967334-10e028bd69f7'),
  },
  {
    title: 'Urban Nest Boutique Hotel',
    description:
      'A boutique hotel in Indiranagar, Bengaluru, with a cafe, co-working space and gym downstairs. Elevator access serves all floors from a step-free entrance, and quiet rooms away from the street can be requested. Rooms include high-speed internet, a dedicated workspace corner and air conditioning.',
    category: 'City',
    propertyType: 'Hotel room',
    address: '100 Feet Road, Indiranagar, Bengaluru',
    city: 'Bengaluru',
    state: 'Karnataka',
    price: 4400,
    cleaningFee: 0,
    serviceFee: 440,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    guests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    amenities: ['Wi-Fi', 'High-speed internet', 'Dedicated workspace', 'Elevator', 'Step-free entrance', 'Quiet room', 'Air conditioning', 'Gym', 'Breakfast'],
    imageKeywords: ['urban-nest', 'bengaluru', 'indiranagar'],
    primaryImage: unsplash('1590490360182-c33d57733427'),
  },
  {
    title: 'Whispering Woods – Glass Forest Cabin',
    description:
      'A secluded glass cabin in the Mukteshwar forest with a private deck, a fireplace, heating and quiet surroundings made for a slower nature stay. There is a small kitchen for simple meals, free parking at the trailhead, and pets are allowed. Days here run on birdsong, board games and long walks under the pines.',
    category: 'Cabins',
    propertyType: 'Entire cabin',
    address: 'Sitla, Mukteshwar',
    city: 'Mukteshwar',
    state: 'Uttarakhand',
    price: 2400,
    cleaningFee: 200,
    serviceFee: 240,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    guests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    amenities: ['Quiet room', 'Kitchen', 'Free parking', 'Pets allowed', 'Fireplace', 'Heating', 'Garden'],
    imageKeywords: ['whispering-woods', 'mukteshwar'],
    primaryImage: unsplash('1441974231531-c6227db76b6e'),
  },
];

// Ratings/review counts kept parallel to LISTINGS for readability above.
const RATINGS = [
  [4.92, 214], [4.85, 167], [4.78, 98], [4.88, 186], [4.71, 243], [4.66, 312],
  [4.54, 289], [4.81, 134], [4.63, 201], [4.74, 356], [4.83, 121], [4.69, 87],
  [4.76, 268], [4.58, 412], [4.79, 143], [4.95, 176], [4.67, 229], [4.89, 64],
];
LISTINGS.forEach((listing, index) => {
  [listing.rating, listing.reviewCount] = RATINGS[index];
});

const slugify = (value) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Presence only — never print credential values.
const cloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME
    && process.env.CLOUDINARY_API_KEY
    && process.env.CLOUDINARY_API_SECRET
  );

const UPLOADS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/** Recursively list image files under server/uploads/ (missing dir => []). */
const scanLocalImages = async (dir = UPLOADS_DIR) => {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await scanLocalImages(fullPath)));
    else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) files.push(fullPath);
  }
  return files.sort();
};

/**
 * Build the 3-image plan for one listing. Each slot:
 *   { kind: 'local' | 'cloudinary' | 'direct', localPath?, url, publicId }
 * `url` is always the Unsplash URL: the upload source for 'cloudinary', and
 * the fallback stored directly if an upload fails or Cloudinary is absent.
 */
const buildImagePlan = (listing, listingIndex, localFiles, usedLocalFiles, useCloudinary) => {
  const normalizedName = (file) =>
    path.basename(file, path.extname(file)).toLowerCase().replace(/[_\s]+/g, '-');
  const localMatches = localFiles.filter(
    (file) =>
      !usedLocalFiles.has(file)
      && listing.imageKeywords.some((keyword) => normalizedName(file).includes(keyword))
  );
  localMatches.forEach((file) => usedLocalFiles.add(file));

  const remoteUrls = [
    listing.primaryImage,
    SECONDARY_IMAGES[listingIndex % SECONDARY_IMAGES.length],
    SECONDARY_IMAGES[(listingIndex + 3) % SECONDARY_IMAGES.length],
  ];

  return remoteUrls.map((url, slotIndex) => {
    const publicId = `seed-${slugify(listing.title)}-${slotIndex + 1}`;
    const localPath = localMatches[slotIndex];
    if (localPath && useCloudinary) return { kind: 'local', localPath, url, publicId };
    if (useCloudinary) return { kind: 'cloudinary', url, publicId };
    return { kind: 'direct', localPath, url, publicId };
  });
};

const buildPlans = async () => {
  const localFiles = await scanLocalImages();
  const usedLocalFiles = new Set();
  const useCloudinary = cloudinaryConfigured();
  const plans = LISTINGS.map((listing, index) =>
    buildImagePlan(listing, index, localFiles, usedLocalFiles, useCloudinary)
  );
  return { plans, localFiles, useCloudinary };
};

const printDryRun = async () => {
  const { plans, localFiles, useCloudinary } = await buildPlans();
  console.log('DRY RUN — no database writes, no uploads.');
  console.log(`Host (would ensure by email): ${CURATED_HOST.name} <${CURATED_HOST.email}> (role: host, verified)`);
  console.log(
    `Cloudinary env present: ${useCloudinary ? 'yes (images would upload)' : 'no (Unsplash URLs stored directly)'}`
  );
  console.log(`Local images found under server/uploads/: ${localFiles.length}`);
  const counts = { local: 0, cloudinary: 0, direct: 0 };
  LISTINGS.forEach((listing, index) => {
    console.log(
      `\n${index + 1}. ${listing.title} — ${listing.city}, ${listing.state} — ₹${listing.price}/night, `
      + `rating ${listing.rating} (${listing.reviewCount} reviews), ${listing.amenities.length} amenities`
    );
    console.log(`   cancellation: ${cancellationPolicyFor(index)}`);
    console.log(`   map: approx ${coordsFor(listing).join(', ')} · house rules: ${houseRulesFor(listing, index).split('\n').length} lines`);
    plans[index].forEach((slot) => {
      counts[slot.kind] += 1;
      if (slot.kind === 'local') {
        console.log(`   image: local upload ${path.relative(process.cwd(), slot.localPath)} -> Cloudinary (${slot.publicId})`);
      } else if (slot.kind === 'cloudinary') {
        console.log(`   image: remote upload ${slot.url} -> Cloudinary (${slot.publicId})`);
      } else {
        const note = slot.localPath
          ? ` (local match ${path.basename(slot.localPath)} unused: Cloudinary not configured)`
          : '';
        console.log(`   image: direct URL ${slot.url}${note}`);
      }
    });
  });
  console.log(
    `\nWould upsert ${LISTINGS.length} listings by title. Image plan: `
    + `${counts.local} local, ${counts.cloudinary} cloudinary, ${counts.direct} direct.`
  );
};

let pool;

const run = async () => {
  if (DRY_RUN) {
    await printDryRun();
    return;
  }

  // Guard before importing db config: src/config/db.js throws on import when
  // DATABASE_URL is unset, so check first and import dynamically after.
  if (!process.env.DATABASE_URL) {
    console.error(
      'ERROR: DATABASE_URL is not set. Set it (e.g. in server/.env) before running the seed, '
      + 'or use --dry-run to preview without a database.'
    );
    process.exitCode = 1;
    return;
  }
  try {
    console.log(`Target database host: ${new URL(process.env.DATABASE_URL).hostname}`);
  } catch {
    console.log('Target database host: (could not parse DATABASE_URL)');
  }

  const db = await import('../src/config/db.js');
  pool = db.pool;
  const useCloudinary = cloudinaryConfigured();
  const imageStorage = useCloudinary ? await import('../src/services/imageStorage.js') : null;
  console.log(
    useCloudinary
      ? 'Cloudinary configured: images will be uploaded.'
      : 'Cloudinary not configured: storing Unsplash URLs directly.'
  );

  await db.initializeDatabase();

  // Ensure the curated host by email (same pattern as src/seed/seed.js).
  const { rows: existingHost } = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [CURATED_HOST.email]
  );
  let hostId = existingHost[0]?.id;
  if (!hostId) {
    hostId = randomUUID();
    const passwordHash = await bcrypt.hash(CURATED_HOST.password, 10);
    const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(CURATED_HOST.name)}`;
    await pool.query(
      `INSERT INTO users (id, name, email, password, avatar, role, bio, host_verified)
       VALUES ($1,$2,$3,$4,$5,'host',$6,TRUE)`,
      [hostId, CURATED_HOST.name, CURATED_HOST.email, passwordHash, avatar, CURATED_HOST.bio]
    );
  } else {
    // Curated host is Staynest-operated, so it is genuinely verified.
    await pool.query('UPDATE users SET host_verified = TRUE WHERE id = $1', [hostId]);
  }
  console.log(`Host: ${CURATED_HOST.name} <${CURATED_HOST.email}> (${hostId})`);

  const { plans } = await buildPlans();
  const imageCounts = { local: 0, cloudinary: 0, direct: 0 };
  let inserted = 0;
  let updated = 0;

  for (const [index, listing] of LISTINGS.entries()) {
    const images = [];
    for (const slot of plans[index]) {
      if (slot.kind === 'direct') {
        images.push(slot.url);
        imageCounts.direct += 1;
        continue;
      }
      try {
        const uploadedUrl = slot.kind === 'local'
          ? await imageStorage.uploadLocalImage(slot.localPath, slot.publicId)
          : await imageStorage.uploadRemoteImage(slot.url, slot.publicId);
        images.push(uploadedUrl);
        imageCounts[slot.kind] += 1;
      } catch (error) {
        console.warn(
          `  ! Image upload failed for "${listing.title}" (${slot.publicId}): ${error.message}. `
          + 'Falling back to direct URL.'
        );
        images.push(slot.url);
        imageCounts.direct += 1;
      }
    }

    const values = [
      listing.title,
      listing.description,
      listing.category,
      listing.propertyType,
      listing.address,
      listing.city,
      listing.state,
      'India',
      listing.price,
      listing.cleaningFee,
      listing.serviceFee,
      listing.checkInTime,
      listing.checkOutTime,
      listing.guests,
      listing.bedrooms,
      listing.beds,
      // Hotels sell several identical rooms at once; entire places 1.
      listing.propertyType === 'Hotel room' ? 6 : 1,
      listing.bathrooms,
      JSON.stringify(listing.amenities),
      JSON.stringify(images),
      hostId,
      listing.rating,
      listing.reviewCount,
      cancellationPolicyFor(index),
      houseRulesFor(listing, index),
      coordsFor(listing)[0],
      coordsFor(listing)[1],
    ];

    // Idempotent upsert by exact title.
    const { rows: existing } = await pool.query(
      'SELECT id FROM listings WHERE title = $1',
      [listing.title]
    );
    if (existing[0]) {
      await pool.query(
        `UPDATE listings SET
           title = $2, description = $3, category = $4, property_type = $5,
           address = $6, city = $7, state = $8, country = $9, price = $10,
           cleaning_fee = $11, service_fee = $12, check_in_time = $13,
           check_out_time = $14, guests = $15, bedrooms = $16, beds = $17,
           total_rooms = $18, bathrooms = $19, amenities = $20::jsonb, images = $21::jsonb,
           host_id = $22, rating = $23, review_count = $24,
           cancellation_policy = $25, house_rules = $26,
           latitude = $27, longitude = $28, updated_at = NOW()
         WHERE id = $1`,
        [existing[0].id, ...values]
      );
      updated += 1;
      console.log(`Updated: ${listing.title}`);
    } else {
      await pool.query(
        `INSERT INTO listings (
           id, title, description, category, property_type, address, city,
           state, country, price, cleaning_fee, service_fee, check_in_time,
           check_out_time, guests, bedrooms, beds, total_rooms, bathrooms, amenities,
           images, host_id, rating, review_count, cancellation_policy,
           house_rules, latitude, longitude
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21::jsonb,$22,$23,$24,$25,$26,$27,$28)`,
        [randomUUID(), ...values]
      );
      inserted += 1;
      console.log(`Inserted: ${listing.title}`);
    }
  }

  console.log('\nSeed complete.');
  console.log(`Host: ${CURATED_HOST.name} <${CURATED_HOST.email}>`);
  console.log(`Listings inserted: ${inserted}, updated: ${updated} (total ${LISTINGS.length})`);
  console.log(
    `Images: ${imageCounts.local} local uploads, ${imageCounts.cloudinary} Cloudinary remote uploads, `
    + `${imageCounts.direct} direct URLs`
  );
};

run()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (pool) await pool.end();
  });
