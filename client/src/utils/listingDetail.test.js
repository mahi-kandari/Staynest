import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bookingTotals,
  deriveHouseRules,
  galleryLayout,
  hostingDuration,
  listingCoords,
  normaliseListing,
  osmEmbedUrl,
  safetyDetails,
  toStringArray,
} from './listingDetail.js';

test('booking totals only count real fees and valid dates', () => {
  assert.deepEqual(
    bookingTotals({ price: 9600, cleaningFee: 0, serviceFee: 0, checkIn: '2026-12-25', checkOut: '2026-12-30' }),
    { nights: 5, subtotal: 48000, cleaningFee: 0, serviceFee: 0, total: 48000, hasDates: true },
  );
  assert.equal(bookingTotals({ price: 9600 }).hasDates, false);
  assert.equal(bookingTotals({ price: 9600, checkIn: '2026-12-30', checkOut: '2026-12-25' }).nights, 0);
  const withFees = bookingTotals({ price: 1000, cleaningFee: 200, serviceFee: 300, checkIn: '2026-12-25', checkOut: '2026-12-27' });
  const twoRooms = bookingTotals({ price: 1000, cleaningFee: 200, serviceFee: 300, checkIn: '2026-12-25', checkOut: '2026-12-27', rooms: 2 });
  assert.equal(twoRooms.subtotal, 4000);
  assert.equal(twoRooms.total, 4500);
  assert.equal(withFees.total, 2500);
});

test('gallery layout adapts to 1-6 photos without empty cells', () => {
  assert.deepEqual(galleryLayout(0), { hero: false, small: 0, showAll: false });
  assert.deepEqual(galleryLayout(1), { hero: true, small: 0, showAll: false });
  assert.deepEqual(galleryLayout(3), { hero: true, small: 2, showAll: true });
  assert.deepEqual(galleryLayout(6), { hero: true, small: 4, showAll: true });
});

test('hosting duration is honest about new hosts', () => {
  const now = new Date('2026-12-25T00:00:00');
  assert.equal(hostingDuration('2026-12-20', now), 'New host');
  assert.equal(hostingDuration('2026-03-25', now), '9 months hosting');
  assert.equal(hostingDuration('2024-12-25', now), '2 years hosting');
  assert.equal(hostingDuration(null, now), null);
});

test('house rules derive from real data only', () => {
  const rules = deriveHouseRules({
    guests: 6,
    amenities: ['Wi-Fi'],
    houseRules: 'No smoking inside.\nNo parties or events.\nQuiet hours after 10:00 pm.',
    description: '',
  });
  assert.deepEqual(rules.map((r) => r.text), [
    'Up to 6 overnight guests', 'No pets', 'No smoking', 'No parties or events', 'Quiet hours',
  ]);
  const petRules = deriveHouseRules({ guests: 2, amenities: ['Pets allowed'], houseRules: null, description: '' });
  assert.equal(petRules[1].text, 'Pets welcome');
  assert.equal(petRules.length, 2);
});

test('safety details only list real amenities', () => {
  assert.deepEqual(safetyDetails({ amenities: ['Wi-Fi', 'Smoke alarm'] }), ['Smoke alarm']);
  assert.deepEqual(safetyDetails({ amenities: ['Wi-Fi'] }), []);
});

test('coords prefer stored values, fall back to city, else null', () => {
  // Host-pinned exact coords are rounded to the approximate area.
  assert.deepEqual(listingCoords({ latitude: 26.912345, longitude: 75.787654, location: { city: 'Jaipur' } }),
    { lat: 26.91, lng: 75.79, approximate: true, source: 'host-pin' });
  assert.equal(listingCoords({ location: { city: 'Haldwani' } }).lat, 29.2183);
  assert.equal(listingCoords({ location: { city: 'Kaladungi Bandobasti', state: 'Uttarakhand' } }).lat, 29.27);
  assert.equal(listingCoords({ location: { city: 'Manali' } }).lat, 32.2396);
  assert.equal(listingCoords({ location: { city: 'Nowhereville' } }), null);
  assert.match(osmEmbedUrl({ lat: 26.9, lng: 75.7 }), /openstreetmap\.org\/export\/embed\.html/);
});

// Regression: legacy rows deliver amenities/images as JSON strings.
// `(amenities || []).some(...)` on a string blanked the listing page.
test('string-shaped amenities/images never crash detail helpers', () => {
  const legacy = {
    guests: '6',
    amenities: JSON.stringify(['Wifi', 'Pet-friendly', 'Smoke alarm']),
    images: JSON.stringify(['https://example.com/a.jpg']),
    houseRules: null,
    description: 'Quiet hours after 10pm. No smoking.',
  };
  assert.equal(deriveHouseRules(legacy)[1].text, 'Pets welcome');
  assert.deepEqual(safetyDetails(legacy), ['Smoke alarm']);
  assert.deepEqual(toStringArray(legacy.images), ['https://example.com/a.jpg']);
  assert.deepEqual(toStringArray('Wifi, Kitchen', { commaSplit: true }), ['Wifi', 'Kitchen']);
  // Image URLs contain commas (CDN transforms): never comma-split them.
  assert.deepEqual(toStringArray('https://cdn.example.com/w_800,h_600/a.jpg'),
    ['https://cdn.example.com/w_800,h_600/a.jpg']);
  assert.deepEqual(toStringArray(null), []);
  assert.deepEqual(toStringArray('[not json'), ['[not json']);
});

test('normaliseListing coerces legacy shapes into render-safe data', () => {
  const listing = normaliseListing({
    _id: '6b00a3e0780026ac576a705e',
    title: 'Little Riyasat',
    description: { nested: true },
    location: 'Haldwani',
    price: '9500',
    guests: '6',
    bedrooms: '3',
    checkInTime: '14:00:00',
    checkOutTime: '11 AM',
    amenities: '["Wifi","Kitchen"]',
    images: '["https://example.com/1.jpg","https://example.com/2.jpg"]',
    host: null,
    rating: '3.5',
    reviewCount: '4',
    houseRules: { pets: false },
    hostReviews: [{ rating: '5', comment: 42, guest: null }, 'junk', null],
    latitude: '29.2183',
    longitude: 'bad',
  });
  assert.equal(listing.description, '');
  assert.equal(listing.location.city, 'Haldwani');
  assert.equal(listing.price, 9500);
  assert.equal(listing.guests, 6);
  assert.equal(listing.checkInTime, '14:00');
  assert.equal(listing.checkOutTime, '11:00');
  assert.deepEqual(listing.amenities, ['Wifi', 'Kitchen']);
  assert.equal(listing.images.length, 2);
  assert.equal(listing.host.name, 'your host');
  assert.equal(listing.houseRules, null);
  assert.equal(listing.hostReviews.length, 1);
  assert.equal(listing.hostReviews[0].guest.name, 'Guest');
  assert.equal(listing.latitude, 29.2183);
  assert.equal(listing.longitude, null);
  assert.equal(normaliseListing(null), null);
  assert.equal(normaliseListing('nope'), null);
  // String location still resolves map coords.
  assert.equal(listingCoords({ location: 'Haldwani' }).lat, 29.2183);
});
