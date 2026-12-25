// Card display title in the familiar "Villa in Manali" / "Room in
// Vashist" style: a clean stay-type label plus the place. The full
// host-written title still shows on the listing page itself; cards
// stay scannable and uniform however long the original title is.

const clean = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

// Keyword rules, most specific first. Checked against the property
// type, then (only when the type is generic) the category.
const TYPE_RULES = [
  [/\bfarm\s*stay\b|\bfarmhouse\b/, 'Farm stay'],
  [/\bhome\s*stay\b|\bhomestay\b/, 'Homestay'],
  [/\bbeach\s*house\b/, 'Beach house'],
  [/\btree\s*house\b/, 'Treehouse'],
  [/\bhouse\s*boat\b/, 'Houseboat'],
  [/\btiny\s*home\b/, 'Tiny home'],
  [/\bhotel\b/, 'Hotel room'],
  [/\bresort\b/, 'Resort stay'],
  [/\bchalet\b/, 'Chalet'],
  [/\bvilla\b/, 'Villa'],
  [/\bmansion\b/, 'Mansion'],
  [/\bcastle\b/, 'Castle'],
  [/\bcabin\b/, 'Cabin'],
  [/\bcottage\b/, 'Cottage'],
  [/\bbungalow\b/, 'Bungalow'],
  [/\bapartment\b|\bflat\b/, 'Apartment'],
  [/\bstudio\b/, 'Studio'],
  [/\btent\b|\bcamp\b/, 'Tent stay'],
  [/\bshared\s+room\b/, 'Shared room'],
  [/\broom\b/, 'Room'],
  [/\bhouse\b|\bhome\b/, 'Home'],
];

// Category labels that describe the stay itself (not a theme like
// Trending or Beachfront). Used only when the property type is the
// generic default, so a seeded villa doesn't read "Home in Goa".
const CATEGORY_LABELS = {
  villas: 'Villa',
  cabins: 'Cabin',
  'mountain cabins': 'Cabin',
  'beach houses': 'Beach house',
  homestays: 'Homestay',
  hotels: 'Hotel room',
  mansions: 'Mansion',
  castles: 'Castle',
  'tiny homes': 'Tiny home',
  plantations: 'Plantation stay',
  countryside: 'Country stay',
};

const GENERIC_TYPES = new Set(['', 'entire place', 'entire home', 'place', 'stay', 'property']);

export const stayTypeLabel = (listing = {}) => {
  const type = clean(listing.propertyType || listing.property_type || listing.type).toLowerCase();
  if (type && !GENERIC_TYPES.has(type)) {
    for (const [pattern, label] of TYPE_RULES) {
      if (pattern.test(type)) return label;
    }
    // Unknown but specific type ("Heritage haveli"): use it as-is,
    // minus the Entire/Private prefix, capitalised.
    const stripped = type.replace(/^(entire|private)\s+/, '');
    return stripped.charAt(0).toUpperCase() + stripped.slice(1);
  }
  const category = clean(listing.category).toLowerCase();
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
  if (type === 'entire home') return 'Home';
  return type ? 'Home' : '';
};

// "Villa in Wingene, Belgium" — country appended only outside India
// (Staynest's home market), state never, to keep cards one line.
export const listingCardTitle = (listing = {}) => {
  const location = listing.location && typeof listing.location === 'object' ? listing.location : {};
  const city = clean(location.city || listing.city);
  const country = clean(location.country || listing.country);
  const label = stayTypeLabel(listing);
  if (!label || !city) return clean(listing.title) || 'Stay';
  const place = country && country.toLowerCase() !== 'india' ? `${city}, ${country}` : city;
  return `${label} in ${place}`;
};
