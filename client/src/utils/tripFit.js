import { hasFamilyCompanion, parseTripDates, parseTripGuests } from './tripDates.js';

const NEEDS = {
  wifi: { label: 'Wi-Fi', keywords: ['wifi', 'wi-fi', 'wireless internet', 'high-speed internet', 'broadband'] },
  workspace: {
    label: 'Workspace',
    keywords: ['workspace', 'work space', 'dedicated desk', 'work desk', 'co-working space', 'coworking space', 'business centre', 'business center'],
  },
  ground_floor: {
    label: 'Ground-floor access',
    keywords: ['ground floor', 'ground-floor', 'ground level', 'ground-level', 'step-free', 'step free', 'stairs-free', 'stairs free', 'no stairs'],
  },
  elevator: { label: 'Elevator or lift', keywords: ['elevator', 'lift'] },
  ground_floor_or_elevator: {
    label: 'No stairs',
    keywords: ['ground floor', 'ground-floor', 'ground level', 'ground-level', 'step-free', 'step free', 'stairs-free', 'stairs free', 'no stairs', 'elevator', 'lift'],
  },
  quiet: { label: 'Quiet', keywords: ['quiet', 'peaceful', 'secluded', 'tranquil', 'soundproof'] },
  accessible: {
    label: 'Accessibility features',
    keywords: ['wheelchair accessible', 'accessible entrance', 'step-free', 'step free', 'accessible bathroom', 'grab bars', 'shower chair'],
  },
  family_friendly: {
    label: 'Family-friendly',
    keywords: ['family-friendly', 'family friendly', 'family room', 'family suite', 'family amenities', 'crib', 'cot', 'high chair', 'child safety gate'],
  },
  kitchen: { label: 'Kitchen', keywords: ['kitchen', 'kitchenette'] },
  parking: { label: 'Parking', keywords: ['parking', 'garage'] },
  air_conditioning: { label: 'Air conditioning', keywords: ['air conditioning', 'air-conditioning'] },
  beachfront: {
    label: 'Beachfront',
    keywords: [
      'beachfront', 'beach house', 'beach stay', 'beach access', 'beach',
      'sea view', 'ocean view', 'seaside', 'sea side', 'by the sea',
    ],
  },
  hills: {
    label: 'Hills',
    keywords: [
      'hill station', 'mountain view', 'hill view', 'mountains', 'mountain',
      'hills', 'hill', 'himalayan', 'himalayas',
    ],
  },
  pool: { label: 'Pool', keywords: ['pool', 'swimming pool'] },
  late_checkout: {
    label: 'Late checkout',
    keywords: ['late checkout', 'late check-out', 'late check out', 'flexible checkout', 'flexible check-out'],
  },
  pet_friendly: { label: 'Pet-friendly', keywords: ['pet-friendly', 'pets allowed', 'pets welcome'] },
};

// A beach request is a place intent, not just another amenity. These
// coastal places count as beach evidence even when a listing forgets to
// say "beach" in its description; inland cities such as Jaipur do not.
const COASTAL_PLACES = [
  'goa', 'candolim', 'morjim', 'alleppey', 'kumarakom', 'kochi', 'varkala',
  'pondicherry', 'puri', 'gokarna',
];

// Likewise a hills request is a place intent: known hill stations count
// as hill evidence even when a listing forgets to say "mountain";
// plains cities such as Delhi and Gurugram do not.
const HILL_PLACES = [
  'manali', 'old manali', 'shimla', 'mussoorie', 'nainital', 'rishikesh',
  'tapovan', 'dharamshala', 'mcleodganj', 'mcleod ganj', 'darjeeling',
  'madikeri', 'coorg', 'mukteshwar', 'munnar', 'lonavala', 'dehradun',
  'kasol', 'dalhousie', 'kasauli', 'lansdowne', 'almora', 'ranikhet',
  'bhimtal', 'ooty', 'kodaikanal', 'mahabaleshwar', 'panchgani',
  'chikmagalur', 'wayanad', 'kalimpong', 'gangtok', 'shillong', 'leh',
];

export const TRIP_FIT_CHIPS = [
  { id: 'work', label: 'Work-friendly', requirementKeys: ['wifi', 'workspace'] },
  { id: 'stairs', label: 'No stairs', requirementKeys: ['ground_floor_or_elevator'] },
  { id: 'parents', label: 'With parents', requirementKeys: ['ground_floor_or_elevator', 'family_friendly'] },
  { id: 'quiet', label: 'Quiet', requirementKeys: ['quiet'] },
  { id: 'budget', label: 'Budget', requirementKeys: [] },
];

export const getNeedDefinition = (key) => NEEDS[key] || null;

const listingText = (listing) => [
  listing.description,
  ...(Array.isArray(listing.amenities) ? listing.amenities : []),
].filter((value) => typeof value === 'string').join(' ').toLowerCase();

const escapedPattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

const keywordEvidence = (text, keywords) => {
  let explicitlyUnavailable = false;
  for (const keyword of keywords) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapedPattern(keyword)}([^a-z0-9]|$)`, 'g');
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      if (/(?:\bno\b|\bnot\b|\bwithout\b|\bunavailable\b|\bdoesn't have\b|\bdoes not have\b)\W*$/.test(before)) {
        explicitlyUnavailable = true;
      } else {
        return { matched: true, unavailable: false };
      }
    }
  }
  return { matched: false, unavailable: explicitlyUnavailable };
};

const listingLocationText = (listing) => [
  listing.location?.address,
  listing.location?.city,
  listing.location?.state,
  listing.address,
  listing.city,
  listing.state,
].filter((value) => typeof value === 'string').join(' ').toLowerCase();

const beachfrontEvidence = (listing, text) => {
  const keyword = keywordEvidence(text, NEEDS.beachfront.keywords);
  const categoryText = [listing.category, listing.propertyType, listing.type]
    .filter((value) => typeof value === 'string')
    .join(' ')
    .toLowerCase();
  const category = keywordEvidence(categoryText, [
    'beachfront', 'beach houses', 'beach house', 'beach stay', 'beach',
  ]);
  const locationText = listingLocationText(listing);
  const coastal = COASTAL_PLACES.some((place) => keywordEvidence(locationText, [place]).matched);

  if (keyword.matched || category.matched || coastal) {
    return { matched: true, unavailable: false };
  }
  return { matched: false, unavailable: keyword.unavailable };
};

export const hasBeachfrontEvidence = (listing) => (
  beachfrontEvidence(listing, listingText(listing)).matched
);

const hillsEvidence = (listing, text) => {
  const keyword = keywordEvidence(text, NEEDS.hills.keywords);
  const categoryText = [listing.category, listing.propertyType, listing.type]
    .filter((value) => typeof value === 'string')
    .join(' ')
    .toLowerCase();
  const category = keywordEvidence(categoryText, [
    'mountain cabins', 'mountains', 'mountain', 'hills', 'hill',
  ]);
  const locationText = listingLocationText(listing);
  const hillStation = HILL_PLACES.some(
    (place) => keywordEvidence(locationText, [place]).matched,
  );

  if (keyword.matched || category.matched || hillStation) {
    return { matched: true, unavailable: false };
  }
  return { matched: false, unavailable: keyword.unavailable };
};

export const hasHillsEvidence = (listing) => (
  hillsEvidence(listing, listingText(listing)).matched
);

export const scoreTripNeeds = (listing, needs) => {
  const text = listingText(listing);
  const matchedRequirements = [];
  const unavailableRequirements = [];
  const notMentionedRequirements = [];
  const requirementStates = {};

  for (const need of needs?.requirements || []) {
    const definition = NEEDS[need.key];
    if (!definition) continue;
    const evidence = need.key === 'beachfront'
      ? beachfrontEvidence(listing, text)
      : need.key === 'hills'
        ? hillsEvidence(listing, text)
        : keywordEvidence(text, definition.keywords);
    if (evidence.matched) {
      matchedRequirements.push(definition.label);
      requirementStates[need.key] = 'matched';
    } else if (evidence.unavailable) {
      unavailableRequirements.push(definition.label);
      requirementStates[need.key] = 'unavailable';
    } else {
      notMentionedRequirements.push(definition.label);
      requirementStates[need.key] = 'not-mentioned';
    }
  }

  const budget = Number(needs?.budgetPerNight);
  const hasBudget = Number.isFinite(budget) && budget > 0;
  const withinBudget = hasBudget ? Number(listing.price) <= budget : null;
  const totalCount = matchedRequirements.length
    + unavailableRequirements.length
    + notMentionedRequirements.length
    + (hasBudget ? 1 : 0);

  const rawScore = totalCount
    ? (matchedRequirements.length + (withinBudget ? 1 : 0)) / totalCount
    : 0;
  // Without beach/hill evidence a stay can still be shown as a fallback
  // when no such stay exists, but it must never look like a strong match
  // merely because it has wifi, a desk, and fits the budget — that is
  // how Gurugram/Delhi stays ranked for a workation in the hills.
  const placeIntentMissing = ['beachfront', 'hills'].some(
    (key) => requirementStates[key] && requirementStates[key] !== 'matched',
  );
  return {
    matchedRequirements,
    unavailableRequirements,
    notMentionedRequirements,
    requirementStates,
    withinBudget,
    matchedCount: matchedRequirements.length + (withinBudget ? 1 : 0),
    totalCount,
    score: placeIntentMissing ? Math.min(rawScore, 0.49) : rawScore,
  };
};

export const tripFitPercent = (score) => {
  const value = Number(score);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value * 100)));
};

// Soft label shown alongside the percentage on the detail page; the
// explanation checklist below carries the underlying evidence.
export const tripFitLabel = (score) => {
  const value = Number(score);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (value >= 0.99) return 'Perfect fit';
  if (value >= 0.66) return 'Great fit';
  if (value >= 0.34) return 'Good fit';
  return 'Partial fit';
};

const SHORT_NEED_LABELS = {
  'Ground-floor access': 'Step-free',
  'Elevator or lift': 'Lift',
  'Accessibility features': 'Accessible',
  'Air conditioning': 'AC',
};

// Plain-language checklist explaining a fit score, one line per need:
// matched first, then not-confirmed, then unavailable. Budget counts
// as a need ("Within budget" / "Over budget"). At most `limit` need
// lines are returned; any remainder collapses into a "+N more" line.
// Returns [{ type: 'matched' | 'not-confirmed' | 'unavailable' | 'more', text }]
export const tripFitExplanation = (fit, { limit = 3 } = {}) => {
  if (!fit) return [];
  const short = (label) => SHORT_NEED_LABELS[label] || label;
  const lines = [
    ...(fit.matchedRequirements || []).map((label) => ({
      type: 'matched',
      text: `✓ ${short(label)}`,
    })),
    ...(fit.withinBudget === true
      ? [{ type: 'matched', text: '✓ Within budget' }]
      : []),
    ...(fit.notMentionedRequirements || []).map((label) => ({
      type: 'not-confirmed',
      text: `— ${short(label)} not confirmed`,
    })),
    ...(fit.unavailableRequirements || []).map((label) => ({
      type: 'unavailable',
      text: `✕ ${short(label)} not available`,
    })),
    ...(fit.withinBudget === false
      ? [{ type: 'unavailable', text: '✕ Over budget' }]
      : []),
  ];
  // Beachfront/Hills are the place intent behind the search, so keep
  // their evidence visible instead of collapsing it into "+N more".
  const placeIndex = lines.findIndex(
    (line) => line.text.includes('Beachfront') || line.text.includes('Hills'),
  );
  if (placeIndex > 0) {
    const [placeLine] = lines.splice(placeIndex, 1);
    lines.unshift(placeLine);
  }
  if (lines.length <= limit) return lines;
  return [
    ...lines.slice(0, limit),
    { type: 'more', text: `+${lines.length - limit} more` },
  ];
};

// Best-fits filtering: 0% matches are hidden, and a beachfront/hills
// request hard-filters to stays with actual beach/hill evidence
// whenever any exist. Only if that would empty the results do
// fallbacks remain (score capped in scoreTripNeeds, checklist saying
// "Beachfront/Hills not confirmed").
export const filterTripFitResults = (listings, needs) => {
  if (!Array.isArray(listings)) return [];
  if (!needs || (!needs.requirements?.length && !needs.budgetPerNight)) return listings;
  const scored = listings.map((listing) => ({
    listing,
    fit: scoreTripNeeds(listing, needs),
  }));
  let remaining = scored.filter(({ fit }) => fit.totalCount === 0 || fit.score > 0);
  for (const key of ['beachfront', 'hills']) {
    const required = (needs.requirements || []).some((need) => need.key === key);
    if (!required) continue;
    const matches = remaining.filter(
      ({ fit }) => fit.requirementStates[key] === 'matched',
    );
    if (matches.length) remaining = matches;
  }
  return remaining.map(({ listing }) => listing);
};

// Backwards-compatible name for the Best-fits filter above.
export const filterZeroTripFit = filterTripFitResults;

export const tripFitHref = (listingId, needs, context = {}) => {
  const params = new URLSearchParams();
  const keys = [...new Set((needs?.requirements || [])
    .map((need) => need.key)
    .filter((key) => Object.hasOwn(NEEDS, key)))];
  const budget = Number(needs?.budgetPerNight);
  if (keys.length) params.set('tf', keys.join(','));
  if (Number.isFinite(budget) && budget > 0) params.set('budget', String(budget));
  // Unified-search context rides along so the booking box opens with
  // the dates/guests the guest already chose.
  if (context.checkIn) params.set('checkIn', context.checkIn);
  if (context.checkOut) params.set('checkOut', context.checkOut);
  if (Number(context.guests) > 1) params.set('guests', String(Number(context.guests)));
  const query = params.toString();
  return `/listings/${listingId}${query ? `?${query}` : ''}`;
};

export const tripNeedsFromSearchParams = (searchParams) => {
  const keys = [...new Set((searchParams.get('tf') || '')
    .split(',')
    .filter((key) => Object.hasOwn(NEEDS, key)))];
  const budget = Number(searchParams.get('budget'));
  const requirements = keys.map((key) => ({
    key,
    label: NEEDS[key].label,
    importance: 2,
  }));
  const budgetPerNight = Number.isFinite(budget) && budget > 0 ? budget : null;
  return requirements.length || budgetPerNight ? { requirements, budgetPerNight } : null;
};

// ---------------------------------------------------------------------------
// Local fallback parser
// Used only when the Trip Fit API is unreachable (e.g. model not configured),
// so describing a trip in your own language never dead-ends. Understands
// common English, Hindi (romanised) and Hinglish phrasing.
// ---------------------------------------------------------------------------

const FALLBACK_PHRASES = {
  wifi: ['wifi', 'wi-fi', 'internet', 'broadband', 'net chahiye', 'online kaam'],
  workspace: ['workspace', 'work desk', 'desk', 'workation', 'remote work', 'kaam ke liye', 'kaam karna', 'laptop', 'office'],
  ground_floor_or_elevator: [
    'no stairs', 'seedhiyan nahi', 'seedhi nahi', 'seedhiyan na ho', 'bina seedhi',
    'ground floor', 'step-free', 'step free', 'lift', 'elevator',
  ],
  accessible: ['wheelchair', 'accessible', 'divyang'],
  quiet: ['quiet', 'peaceful', 'shaant', 'shant', 'sukoon', 'secluded', 'bheed nahi', 'shor nahi'],
  family_friendly: [
    'family', 'parivaar', 'parivar', 'bacche', 'bachche', 'kids', 'children',
    'parents', 'parent', 'mummy papa', 'maa papa', 'amma appa', 'elderly', 'senior',
  ],
  kitchen: ['kitchen', 'khana banana', 'khana banane', 'cooking', 'rasoi'],
  parking: ['parking', 'gaadi', 'car parking'],
  air_conditioning: ['air conditioning', 'ac chahiye', 'ac wala', 'thanda kamra'],
  beachfront: [
    'beachfront', 'beach house', 'beach stay', 'beach ke paas', 'beach',
    'sea view', 'ocean view', 'seaside', 'sea side', 'by the sea',
    'samundar ke paas', 'samundar', 'samundra',
  ],
  hills: [
    'hill station', 'in the hills', ' hills ', ' hills,', ' hill ',
    'mountains', 'mountain', 'pahadon', 'pahado', 'pahadi', 'pahad',
  ],
  pool: ['pool', 'swimming'],
  late_checkout: [
    'late checkout', 'late check-out', 'late check out', 'flexible checkout',
    'flexible check-out', 'checkout late', 'check-out late', 'der se checkout',
  ],
  pet_friendly: ['pet', 'dog', 'kutta', 'cat friendly'],
};

const FALLBACK_DESTINATIONS = [
  'Goa', 'Candolim', 'Morjim', 'Manali', 'Jaipur', 'Udaipur', 'Rishikesh', 'Tapovan',
  'Alleppey', 'Kumarakom', 'Madikeri', 'Coorg', 'Darjeeling', 'Lonavala', 'Mumbai',
  'Bengaluru', 'Bangalore', 'Delhi', 'Gurugram', 'Mukteshwar', 'Mussoorie', 'Shimla',
  'Varanasi', 'Kochi', 'Pondicherry', 'Munnar', 'Nainital', 'Dehradun', 'Agra',
  'Varkala', 'Puri', 'Gokarna',
];


// Fuzzy destination matching for common typos ("japiur", "manli").
// Damerau distance counts an adjacent transposition as one edit.
// Exact names always win; fuzzy matching is deliberately conservative
// (known cities of 5+ letters, distance <= 2, unambiguous best match)
// so ordinary trip words do not turn into destinations. Goa is the
// one short exception: a duplicated trailing letter ("goaa").
const damerauDistance = (a, b) => {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
};

const FUZZY_STOPWORDS = new Set([
  'trip', 'with', 'parent', 'parents', 'sath', 'saath', 'nights', 'night',
  'weekend', 'next', 'family', 'quiet', 'beach', 'friends', 'budget',
  'under', 'stay', 'villa', 'hotel', 'room', 'pool', 'wifi', 'work',
  'hills', 'goal', 'good', 'near', 'place', 'places', 'want', 'need',
]);

const findDestination = (description) => {
  const text = ` ${String(description || '').toLowerCase()} `;
  const exact = FALLBACK_DESTINATIONS.find(
    (place) => text.includes(` ${place.toLowerCase()} `) || text.includes(` ${place.toLowerCase()},`),
  );
  if (exact) return exact;

  const tokens = [...text.matchAll(/[a-z]+/g)].map((match) => match[0]);
  let best = null;
  for (const [tokenIndex, token] of tokens.entries()) {
    if (token.length < 4 || FUZZY_STOPWORDS.has(token)) continue;
    const candidates = [];
    for (const place of FALLBACK_DESTINATIONS) {
      const city = place.toLowerCase();
      let distance = null;
      if (city.length >= 5 && Math.abs(token.length - city.length) <= 2) {
        const value = damerauDistance(token, city);
        if (value <= 2) distance = value;
      } else if (
        city.length < 5
        && token.length === city.length + 1
        && token.startsWith(city)
        && token.at(-1) === token.at(-2)
      ) {
        distance = 1;
      }
      if (distance !== null) candidates.push({ place, distance });
    }
    if (!candidates.length) continue;
    candidates.sort((a, b) => a.distance - b.distance);
    // Ambiguous typo (equally close to two cities): do not guess.
    if (candidates.length > 1 && candidates[0].distance === candidates[1].distance) continue;
    const candidate = { ...candidates[0], tokenIndex };
    if (!best
      || candidate.distance < best.distance
      || (candidate.distance === best.distance && candidate.tokenIndex < best.tokenIndex)) {
      best = candidate;
    }
  }
  return best?.place || null;
};

const parseBudget = (text) => {
  const amount = (value, unit) => {
    const number = Number(String(value).replace(/,/g, ''));
    if (!Number.isFinite(number) || number <= 0) return null;
    return unit ? number * 1000 : number;
  };
  // "₹3,000 ke andar", "3k tak", "3000 se kam", "2.5 hazaar budget mein"
  let match = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|hazaar|hazar|thousand)?\s*(?:ke andar|ke ander|tak|se kam|se neeche|budget mein|budget me)\b/);
  if (match) return amount(match[1], match[2]);
  // "under ₹2500", "budget 3k", "within 4000", "max 2 hazaar"
  match = text.match(/\b(?:under|below|within|max(?:imum)?|budget(?: of)?|upto|up to)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|hazaar|hazar|thousand)?\b/);
  if (match) return amount(match[1], match[2]);
  // "sasta" / "budget" with a bare amount nearby: "budget stay 2000"
  match = text.match(/\b(?:sasta|budget|cheap)\b[^0-9]{0,24}(?:₹|rs\.?)?\s*(\d[\d,]{2,})\s*(k|hazaar|hazar)?\b/);
  if (match) return amount(match[1], match[2]);
  return null;
};

const parseGuestCount = (text) => parseTripGuests(text);

export const parseTripDescriptionFallback = (description, today) => {
  const text = ` ${String(description || '').toLowerCase()} `;
  const requirements = Object.entries(FALLBACK_PHRASES)
    .filter(([, phrases]) => phrases.some((phrase) => text.includes(phrase)))
    .map(([key]) => ({ key, label: NEEDS[key].label, importance: 2 }));
  // Travelling with a parent / family / elderly companion implies
  // step-free + family-friendly needs, so Best fits shows % scores and
  // the available / not-confirmed checklist instead of place-only.
  if (hasFamilyCompanion(description)) {
    for (const key of ['ground_floor_or_elevator', 'family_friendly']) {
      if (!requirements.some((need) => need.key === key)) {
        requirements.push({ key, label: NEEDS[key].label, importance: 2 });
      }
    }
    const order = Object.keys(FALLBACK_PHRASES);
    requirements.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }
  const location = findDestination(description);
  const { checkIn, checkOut } = today ? parseTripDates(description, today) : parseTripDates(description);
  return {
    requirements,
    budgetPerNight: parseBudget(text),
    guestCount: parseGuestCount(text),
    location,
    checkIn,
    checkOut,
    purpose: '',
  };
};

// ---------------------------------------------------------------------------
// Need-based rails for the homepage: Horizontal rails, but
// organised by what the trip needs instead of only by destination.
// ---------------------------------------------------------------------------

const railText = (listing) => [
  listing.title,
  listing.description,
  listing.category,
  listing.propertyType,
  listing.location?.city,
  listing.location?.state,
  ...(Array.isArray(listing.amenities) ? listing.amenities : []),
].filter((value) => typeof value === 'string').join(' ').toLowerCase();

const hasAny = (text, words) => words.some((word) => text.includes(word));

const BEACH_PLACES = COASTAL_PLACES;

const CITY_PLACES = ['mumbai', 'delhi', 'new delhi', 'bengaluru', 'bangalore', 'gurugram', 'gurgaon', 'hyderabad', 'chennai', 'pune', 'kolkata', 'jaipur'];

// Category ids most relevant to a Trip Fit search, in priority order.
// The category strip moves these to the front (after All Places) so the
// filter row adapts to what the guest actually described.
export const preferredCategoryIds = (tripNeeds) => {
  if (!tripNeeds) return [];
  const keys = new Set((tripNeeds.requirements || []).map((need) => need.key));
  const text = `${tripNeeds.description || ''} ${tripNeeds.location || ''}`.toLowerCase();
  const budget = Number(tripNeeds.budgetPerNight) || 0;
  const guests = Number(tripNeeds.guestCount) || 0;
  const preferred = [];
  const add = (...ids) => {
    for (const id of ids) if (!preferred.includes(id)) preferred.push(id);
  };

  if (keys.has('beachfront') || hasAny(text, [...BEACH_PLACES, 'beach', 'samundar', 'seaside'])) add('Beachfront', 'Beach Houses');
  if (keys.has('pool')) add('Amazing Pools', 'Villas');
  if (keys.has('hills') || hasAny(text, [...HILL_PLACES, 'hills', 'pahad', 'mountain'])) add('Mountain Cabins', 'Cabins', 'Countryside');
  if (keys.has('wifi') || keys.has('workspace')) add('Homestays', 'Cabins');
  if (keys.has('quiet')) add('Countryside', 'Cabins', 'Mountain Cabins');
  if (keys.has('family_friendly') || keys.has('ground_floor') || keys.has('ground_floor_or_elevator') || keys.has('accessible')) {
    add('Homestays', 'Villas');
  }
  if (keys.has('elevator')) add('Hotels', 'Iconic Cities');
  if (keys.has('kitchen') || keys.has('parking') || keys.has('pet_friendly')) add('Homestays', 'Villas');
  if (hasAny(text, CITY_PLACES)) add('Iconic Cities', 'Hotels');
  if (hasAny(text, ['luxury', 'luxurious', 'premium', 'royal', 'mansion', 'palace']) || budget >= 10000) {
    add('Mansions', 'Villas', 'Hotels');
  }
  if (guests >= 6) add('Villas', 'Beach Houses', 'Mansions');
  if (budget > 0 && budget <= 2500) add('Homestays', 'Tiny Homes');
  return preferred;
};

export const NEED_RAILS = [
  {
    id: 'workation-hills',
    title: 'Workation-ready in the hills',
    subtitle: 'Fast wifi and a proper desk, with a view',
    query: 'Workation in the hills — fast wifi, dedicated workspace, quiet, under ₹4,000',
    match: (listing, text) => hasAny(text, HILL_PLACES)
      && hasAny(text, ['wifi', 'wi-fi', 'workspace', 'work desk', 'dedicated desk']),
  },
  {
    id: 'step-free-parents',
    title: 'Step-free stays for parents',
    subtitle: 'Ground-floor rooms and lifts, no seedhiyan',
    query: 'Parents ke saath — seedhiyan nahi chahiye, ground floor ya lift, shaant jagah, ₹3,500 ke andar',
    match: (listing, text) => hasAny(text, ['step-free', 'step free', 'ground-floor', 'ground floor', 'elevator', 'lift']),
  },
  {
    id: 'quiet-slow',
    title: 'Quiet places to slow down',
    subtitle: 'Shaant corners, away from the bheed',
    query: 'Shaant jagah chahiye, sukoon wala stay, bheed nahi, under ₹3,000',
    match: (listing, text) => hasAny(text, ['quiet', 'peaceful', 'secluded', 'tranquil']),
  },
  {
    id: 'beach-group',
    title: 'Beach stays for a group',
    subtitle: 'Room for the whole gang near the water',
    query: 'Beach house for 6 friends, pool, kitchen, late checkout',
    match: (listing, text) => hasAny(text, [...BEACH_PLACES, 'beach'])
      && (Number(listing.guests) >= 4 || hasAny(text, ['pool'])),
  },
  {
    id: 'weekend-getaways',
    title: 'Weekend getaways',
    subtitle: 'Easy escapes that guests rate highly',
    query: 'Weekend getaway, family ke saath, pool aur parking, ₹5,000 tak',
    match: (listing) => Number(listing.price) > 0 && Number(listing.price) <= 6000,
  },
];

// A listing should never appear twice in a rail or the results grid —
// dedupe by id, and by title+city for copies that got a fresh id.
export const dedupeListings = (listings) => {
  if (!Array.isArray(listings)) return [];
  const seenIds = new Set();
  const seenTitleCity = new Set();
  return listings.filter((listing) => {
    if (!listing) return false;
    const id = listing._id || listing.id;
    const titleCity = `${String(listing.title || '').trim().toLowerCase()}|${String(listing.location?.city || listing.city || '').trim().toLowerCase()}`;
    if ((id && seenIds.has(id)) || (titleCity !== '|' && seenTitleCity.has(titleCity))) {
      return false;
    }
    if (id) seenIds.add(id);
    if (titleCity !== '|') seenTitleCity.add(titleCity);
    return true;
  });
};

export const buildNeedRails = (listings, { minPerRail = 3, maxPerRail = 10 } = {}) => {
  const unique = dedupeListings(listings);
  if (!unique.length) return [];
  return NEED_RAILS
    .map((rail) => ({
      ...rail,
      listings: unique
        .filter((listing) => rail.match(listing, railText(listing)))
        .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))
        .slice(0, maxPerRail),
    }))
    .filter((rail) => rail.listings.length >= minPerRail);
};

// ---------------------------------------------------------------------------
// Rail recommendations: only 3 of the 5 need rails show at a time, chosen
// from the user's own signals (Trip Fit searches + category clicks,
// persisted per user) so different users see different rows. Cold start
// for a logged-in user is a deterministic per-user rotation; guests get
// the sensible default triple. Pure functions — storage lives in the page.
// ---------------------------------------------------------------------------

export const userPreferenceKey = (user) => {
  const identity = user?._id || user?.id || user?.email || user?.name;
  return identity ? String(identity) : 'guest';
};

// Small stable hash (FNV-1a) for deterministic per-user ordering.
export const hashPreferenceSeed = (value) => {
  let hash = 0x811c9dc5;
  const text = String(value || '');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

export const emptyPreferenceCounts = () => ({ needs: {}, categories: {}, topics: {} });

const normalizeCounts = (counts) => ({
  needs: { ...(counts?.needs || {}) },
  categories: { ...(counts?.categories || {}) },
  topics: { ...(counts?.topics || {}) },
});

const bump = (bucket, key, amount = 1) => {
  if (key) bucket[key] = (Number(bucket[key]) || 0) + amount;
};

// Topics a Trip Fit description implies beyond explicit need keys.
const topicsForTripNeeds = (tripNeeds) => {
  const topics = [];
  const text = `${tripNeeds?.description || ''} ${tripNeeds?.location || ''}`.toLowerCase();
  const budget = Number(tripNeeds?.budgetPerNight) || 0;
  const guests = Number(tripNeeds?.guestCount) || 0;
  const needKeys = new Set((tripNeeds?.requirements || []).map((need) => need.key));
  if (needKeys.has('beachfront') || hasAny(text, [...BEACH_PLACES, 'beach', 'samundar', 'seaside'])) topics.push('beach');
  if (needKeys.has('hills') || hasAny(text, [...HILL_PLACES, 'hills', 'pahad', 'mountain'])) topics.push('hills');
  if (hasAny(text, ['weekend', 'short trip', '2 din', 'do din', 'nearby', 'paas mein'])) topics.push('weekend');
  if (guests >= 5 || hasAny(text, ['friends', 'dost', 'group', 'gang'])) topics.push('group');
  if (budget > 0 && budget <= 5000) topics.push('budget');
  return topics;
};

export const recordTripFitPreferences = (counts, tripNeeds) => {
  const next = normalizeCounts(counts);
  if (!tripNeeds) return next;
  for (const need of tripNeeds.requirements || []) bump(next.needs, need.key);
  for (const categoryId of preferredCategoryIds(tripNeeds)) bump(next.categories, categoryId);
  for (const topic of topicsForTripNeeds(tripNeeds)) bump(next.topics, topic);
  return next;
};

export const recordCategoryPreference = (counts, categoryId) => {
  const next = normalizeCounts(counts);
  if (categoryId && categoryId !== 'All') bump(next.categories, categoryId);
  return next;
};

// How strongly each signal points at each rail.
const RAIL_SIGNAL_WEIGHTS = {
  'workation-hills': {
    needs: { wifi: 3, workspace: 3, quiet: 1 },
    topics: { hills: 2 },
    categories: { 'Mountain Cabins': 2, Cabins: 1, Countryside: 1, Homestays: 1, Plantations: 1 },
  },
  'step-free-parents': {
    needs: {
      ground_floor: 3, ground_floor_or_elevator: 3, elevator: 3, accessible: 3, family_friendly: 2,
    },
    topics: {},
    categories: { Homestays: 1, Villas: 1, Hotels: 1 },
  },
  'quiet-slow': {
    needs: { quiet: 4 },
    topics: { hills: 1 },
    categories: { Countryside: 2, Cabins: 2, 'Mountain Cabins': 1, Plantations: 1 },
  },
  'beach-group': {
    needs: { beachfront: 5, pool: 3, late_checkout: 1, kitchen: 1 },
    topics: { beach: 4, group: 2 },
    categories: { Beachfront: 3, 'Beach Houses': 3, 'Amazing Pools': 2, Villas: 1 },
  },
  'weekend-getaways': {
    needs: { pool: 1, kitchen: 1, parking: 1, family_friendly: 1 },
    topics: { weekend: 4, budget: 2 },
    categories: { Homestays: 1, Villas: 1, Countryside: 1, 'Beach Houses': 1, 'Tiny Homes': 1 },
  },
};

const scoreCounts = (counts, weight) => {
  const scores = {};
  for (const [railId, signals] of Object.entries(RAIL_SIGNAL_WEIGHTS)) {
    let score = 0;
    for (const [bucket, weights] of Object.entries(signals)) {
      for (const [key, points] of Object.entries(weights)) {
        score += (Number(counts?.[bucket]?.[key]) || 0) * points * weight;
      }
    }
    scores[railId] = score;
  }
  return scores;
};

// Current search counts far more than history, so an active Trip Fit
// query pulls its matching rails to the front of the visible three.
export const railPreferenceScores = ({ tripNeeds = null, preferenceCounts = null } = {}) => {
  const scores = scoreCounts(normalizeCounts(preferenceCounts), 1);
  if (tripNeeds) {
    const current = scoreCounts(recordTripFitPreferences(emptyPreferenceCounts(), tripNeeds), 6);
    for (const railId of Object.keys(scores)) scores[railId] += current[railId] || 0;
  }
  return scores;
};

export const selectNeedRails = (rails, {
  userKey = 'guest',
  tripNeeds = null,
  preferenceCounts = null,
  limit = 3,
} = {}) => {
  if (!Array.isArray(rails) || !rails.length) return [];
  const scores = railPreferenceScores({ tripNeeds, preferenceCounts });
  const hasSignals = Object.values(scores).some((score) => score > 0);
  const isGuest = !userKey || userKey === 'guest';

  // Guest with no history: the sensible default triple, in rail order.
  if (!hasSignals && isGuest) return rails.slice(0, limit);

  // Logged-in cold start (or ties): deterministic per-user rotation, so
  // user A and user B see different triples but each user is stable.
  const tieBreak = (rail) => hashPreferenceSeed(`${userKey}:${rail.id}`);
  return rails
    .map((rail, index) => ({ rail, index, score: scores[rail.id] || 0, tie: tieBreak(rail) }))
    .sort((a, b) => b.score - a.score
      || (isGuest ? a.index - b.index : b.tie - a.tie))
    .slice(0, limit)
    .map(({ rail }) => rail);
};
