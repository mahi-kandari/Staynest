import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNeedRails,
  dedupeListings,
  filterTripFitResults,
  filterZeroTripFit,
  preferredCategoryIds,
  recordCategoryPreference,
  recordTripFitPreferences,
  selectNeedRails,
  userPreferenceKey,
  parseTripDescriptionFallback,
  scoreTripNeeds,
  tripFitHref,
  tripFitExplanation,
  tripFitLabel,
  tripFitPercent,
  tripNeedsFromSearchParams,
} from './tripFit.js';

test('scores all requested needs and keeps unsupported listing details as not mentioned', () => {
  const fit = scoreTripNeeds({
    title: 'Remote-work cottage',
    description: 'High-speed Wi-Fi and a dedicated workspace.',
    amenities: [],
    price: 2000,
  }, {
    requirements: [
      { key: 'wifi' },
      { key: 'workspace' },
      { key: 'ground_floor_or_elevator' },
    ],
    budgetPerNight: 2500,
  });

  assert.equal(fit.matchedCount, 3);
  assert.equal(fit.totalCount, 4);
  assert.deepEqual(fit.notMentionedRequirements, ['No stairs']);
  assert.equal(fit.withinBudget, true);
});

test('reports explicit absence and over-budget prices without treating them as unknown', () => {
  const fit = scoreTripNeeds({
    title: 'City room',
    description: 'No Wi-Fi available.',
    amenities: [],
    price: 4500,
  }, {
    requirements: [{ key: 'wifi' }],
    budgetPerNight: 3000,
  });

  assert.equal(fit.matchedCount, 0);
  assert.equal(fit.totalCount, 2);
  assert.deepEqual(fit.unavailableRequirements, ['Wi-Fi']);
  assert.equal(fit.withinBudget, false);
});

test('requires explicit family and work amenities instead of matching generic wording', () => {
  const needs = {
    requirements: [{ key: 'workspace' }, { key: 'family_friendly' }],
    budgetPerNight: null,
  };
  const vagueListing = scoreTripNeeds({
    description: 'A hotel for families and friends with a front desk.',
    amenities: ['Wi-Fi'],
  }, needs);
  const supportedListing = scoreTripNeeds({
    description: '',
    amenities: ['Co-working space', 'Family room'],
  }, needs);

  assert.deepEqual(vagueListing.notMentionedRequirements, ['Workspace', 'Family-friendly']);
  assert.deepEqual(supportedListing.matchedRequirements, ['Workspace', 'Family-friendly']);
});

test('scores distinct step-free and accessibility features when listings state them', () => {
  const fit = scoreTripNeeds({
    description: '',
    amenities: ['Ground-floor bedroom', 'Elevator', 'Accessible bathroom'],
  }, {
    requirements: [
      { key: 'ground_floor' },
      { key: 'elevator' },
      { key: 'accessible' },
    ],
    budgetPerNight: null,
  });

  assert.deepEqual(fit.matchedRequirements, [
    'Ground-floor access',
    'Elevator or lift',
    'Accessibility features',
  ]);
  assert.deepEqual(fit.notMentionedRequirements, []);
});

test('carries only supported needs and budget into the listing URL', () => {
  const href = tripFitHref('stay-1', {
    requirements: [{ key: 'wifi' }, { key: 'unknown' }],
    budgetPerNight: 2500,
  });
  const params = new URLSearchParams(href.split('?')[1]);
  const needs = tripNeedsFromSearchParams(params);

  assert.equal(href, '/listings/stay-1?tf=wifi&budget=2500');
  assert.deepEqual(needs.requirements.map((need) => need.key), ['wifi']);
  assert.equal(needs.budgetPerNight, 2500);
});

test('fallback parser understands Hinglish needs, budget and guests', () => {
  const parsed = parseTripDescriptionFallback(
    'Parents ke saath Goa jana hai, seedhiyan nahi chahiye, shaant jagah, 3k ke andar',
  );
  const keys = parsed.requirements.map((need) => need.key);
  assert.ok(keys.includes('ground_floor_or_elevator'));
  assert.ok(keys.includes('quiet'));
  assert.ok(keys.includes('family_friendly'));
  assert.equal(parsed.budgetPerNight, 3000);
  assert.equal(parsed.guestCount, 3);
  assert.equal(parsed.location, 'Goa');
});

test('fallback parser reads workation and group phrasing', () => {
  const parsed = parseTripDescriptionFallback(
    'Beach house for 6 friends, pool, kaam ke liye fast wifi, under ₹2,500',
  );
  const keys = parsed.requirements.map((need) => need.key);
  assert.ok(keys.includes('pool'));
  assert.ok(keys.includes('wifi'));
  assert.ok(keys.includes('workspace'));
  assert.equal(parsed.budgetPerNight, 2500);
  assert.equal(parsed.guestCount, 6);
});

test('need rails group listings by trip need and hide when too few', () => {
  const listing = (overrides) => ({
    _id: Math.random().toString(36).slice(2),
    title: 'Stay',
    description: '',
    amenities: [],
    price: 3000,
    rating: 4.9,
    guests: 4,
    location: { city: 'Manali', state: 'Himachal Pradesh' },
    ...overrides,
  });
  const listings = [
    listing({ title: 'Quiet Cottage', description: 'Quiet cottage with wifi and a dedicated workspace.' }),
    listing({ title: 'Peaceful Stay', description: 'Peaceful stay, high-speed wifi, work desk.' }),
    listing({ title: 'Wifi Retreat', description: 'Quiet wifi workspace retreat.' }),
    listing({ title: 'Step-Free Haveli', location: { city: 'Jaipur', state: 'Rajasthan' }, description: 'Step-free entrance, elevator.' }),
  ];
  const rails = buildNeedRails(listings);
  const workation = rails.find((rail) => rail.id === 'workation-hills');
  assert.equal(workation.listings.length, 3);
  assert.equal(rails.find((rail) => rail.id === 'step-free-parents'), undefined);
  assert.deepEqual(buildNeedRails([]), []);
});

test('dedupeListings removes repeats by id and by title+city', () => {
  const cabin = { _id: 'a1', title: 'Pine Cabin', location: { city: 'Manali' } };
  const listings = [
    cabin,
    { ...cabin },
    { _id: 'b2', title: ' pine cabin ', location: { city: 'manali' } },
    { _id: 'c3', title: 'Pine Cabin', location: { city: 'Shimla' } },
    { _id: 'd4', title: 'Beach House', location: { city: 'Candolim' } },
  ];
  assert.deepEqual(dedupeListings(listings).map((l) => l._id), ['a1', 'c3', 'd4']);
  assert.deepEqual(dedupeListings(null), []);
});

test('filterZeroTripFit hides 0% matches only when Trip Fit is active', () => {
  const listings = [
    { _id: 'pool', description: 'Private pool and wifi.', price: 9000 },
    { _id: 'plain', description: 'Simple room.', price: 9000 },
    { _id: 'cheap', description: 'Simple room.', price: 2000 },
  ];
  const needs = { requirements: [{ key: 'pool' }], budgetPerNight: 3000 };
  assert.deepEqual(filterZeroTripFit(listings, needs).map((l) => l._id), ['pool', 'cheap']);
  assert.equal(filterZeroTripFit(listings, null).length, 3);
  assert.equal(filterZeroTripFit(listings, { requirements: [] }).length, 3);
  assert.deepEqual(filterZeroTripFit(null, needs), []);
});

test('preferredCategoryIds adapts the filter row to the described trip', () => {
  assert.deepEqual(
    preferredCategoryIds({ requirements: [{ key: 'pool' }], description: 'beach stay with friends', location: 'Goa' }),
    ['Beachfront', 'Beach Houses', 'Amazing Pools', 'Villas'],
  );
  assert.deepEqual(
    preferredCategoryIds({ requirements: [{ key: 'wifi' }, { key: 'workspace' }, { key: 'quiet' }], description: 'workation in the hills' }),
    ['Mountain Cabins', 'Cabins', 'Countryside', 'Homestays'],
  );
  assert.deepEqual(
    preferredCategoryIds({ requirements: [{ key: 'family_friendly' }, { key: 'ground_floor_or_elevator' }], budgetPerNight: 2500 }),
    ['Homestays', 'Villas', 'Tiny Homes'],
  );
  assert.deepEqual(
    preferredCategoryIds({ requirements: [], location: 'Mumbai', budgetPerNight: 12000 }),
    ['Iconic Cities', 'Hotels', 'Mansions', 'Villas'],
  );
  assert.deepEqual(preferredCategoryIds(null), []);
  assert.deepEqual(preferredCategoryIds({ requirements: [] }), []);
});

const ALL_RAILS = [
  'workation-hills', 'step-free-parents', 'quiet-slow', 'beach-group', 'weekend-getaways',
].map((id) => ({ id, listings: [1, 2, 3] }));

test('selectNeedRails shows exactly 3 rails, guest cold start is the default triple', () => {
  const selected = selectNeedRails(ALL_RAILS, { userKey: 'guest' });
  assert.deepEqual(selected.map((r) => r.id), [
    'workation-hills', 'step-free-parents', 'quiet-slow',
  ]);
  assert.equal(selectNeedRails(ALL_RAILS.slice(0, 2), { userKey: 'guest' }).length, 2);
  assert.deepEqual(selectNeedRails([], { userKey: 'guest' }), []);
});

test('logged-in cold start is deterministic per user and differs between users', () => {
  const triples = new Set();
  for (let i = 1; i <= 24; i += 1) {
    const key = userPreferenceKey({ _id: `user-${i}`, name: `User ${i}` });
    const first = selectNeedRails(ALL_RAILS, { userKey: key }).map((r) => r.id);
    const again = selectNeedRails(ALL_RAILS, { userKey: key }).map((r) => r.id);
    assert.equal(first.length, 3);
    assert.deepEqual(first, again);
    triples.add(first.join(','));
  }
  // Different users land on different triples (variety, not one fixed set).
  assert.ok(triples.size >= 4, `expected varied triples, got ${triples.size}`);
  assert.equal(userPreferenceKey(null), 'guest');
  assert.equal(userPreferenceKey({ email: 'a@example.com' }), 'a@example.com');
});

test('persisted signals boost matching rails into the visible three', () => {
  let counts = recordTripFitPreferences(null, {
    requirements: [{ key: 'pool' }],
    description: 'beach house with friends in Goa',
    location: 'Goa',
    guestCount: 6,
  });
  counts = recordCategoryPreference(counts, 'Beachfront');
  const selected = selectNeedRails(ALL_RAILS, {
    userKey: 'user-beach',
    preferenceCounts: counts,
  }).map((r) => r.id);
  assert.equal(selected[0], 'beach-group');
  assert.equal(selected.length, 3);

  const quietCounts = recordTripFitPreferences(null, {
    requirements: [{ key: 'quiet' }, { key: 'ground_floor_or_elevator' }, { key: 'family_friendly' }],
    description: 'parents ke saath shaant jagah, seedhiyan nahi',
  });
  const quietSelected = selectNeedRails(ALL_RAILS, {
    userKey: 'user-parents',
    preferenceCounts: quietCounts,
  }).map((r) => r.id);
  assert.ok(quietSelected.includes('quiet-slow'));
  assert.ok(quietSelected.includes('step-free-parents'));
});

test('active Trip Fit query ranks its matching rails first', () => {
  const selected = selectNeedRails(ALL_RAILS, {
    userKey: 'guest',
    tripNeeds: {
      requirements: [{ key: 'wifi' }, { key: 'workspace' }],
      description: 'workation in the hills',
    },
  }).map((r) => r.id);
  assert.equal(selected[0], 'workation-hills');
  assert.equal(selected.length, 3);
});

test('soft fit labels use the documented thresholds alongside the percentage', () => {
  assert.equal(tripFitLabel(1), 'Perfect fit');
  assert.equal(tripFitLabel(0.99), 'Perfect fit');
  assert.equal(tripFitLabel(0.98), 'Great fit');
  assert.equal(tripFitLabel(0.66), 'Great fit');
  assert.equal(tripFitLabel(0.65), 'Good fit');
  assert.equal(tripFitLabel(0.34), 'Good fit');
  assert.equal(tripFitLabel(0.33), 'Partial fit');
  assert.equal(tripFitLabel(0.01), 'Partial fit');
  assert.equal(tripFitLabel(0), null);
});

test('explanation checklist prioritises matched, then not-confirmed, then unavailable', () => {
  const fit = scoreTripNeeds({
    description: 'Step-free entrance, quiet rooms. No pool.',
    amenities: [],
    price: 2500,
  }, {
    requirements: [
      { key: 'ground_floor' },
      { key: 'quiet' },
      { key: 'workspace' },
      { key: 'pool' },
    ],
    budgetPerNight: 3000,
  });
  assert.deepEqual(tripFitExplanation(fit, { limit: 10 }), [
    { type: 'matched', text: '✓ Step-free' },
    { type: 'matched', text: '✓ Quiet' },
    { type: 'matched', text: '✓ Within budget' },
    { type: 'not-confirmed', text: '— Workspace not confirmed' },
    { type: 'unavailable', text: '✕ Pool not available' },
  ]);
  // Card view: 3 need lines, remainder collapses into "+N more".
  assert.deepEqual(tripFitExplanation(fit).map((line) => line.text), [
    '✓ Step-free',
    '✓ Quiet',
    '✓ Within budget',
    '+2 more',
  ]);
});

test('explanation reports over-budget honestly', () => {
  const lines = tripFitExplanation({
    matchedRequirements: ['Wi-Fi'],
    notMentionedRequirements: [],
    unavailableRequirements: [],
    withinBudget: false,
  });
  assert.deepEqual(lines.map((line) => line.text), ['✓ Wi-Fi', '✕ Over budget']);
});


test('fallback parser understands the beach-with-friends example end to end', () => {
  const parsed = parseTripDescriptionFallback(
    'A beach stay with friends, pool if possible, late checkout would be great under 30000 with my dog',
  );
  assert.deepEqual(parsed.requirements.map((need) => need.key), [
    'beachfront',
    'pool',
    'late_checkout',
    'pet_friendly',
  ]);
  assert.equal(parsed.budgetPerNight, 30000);
  // "With friends" has no number, so no guest count is invented.
  assert.equal(parsed.guestCount, null);
});

test('fallback parser understands samundar and late checkout phrasing', () => {
  const parsed = parseTripDescriptionFallback(
    'Samundar ke paas stay chahiye, late check-out milega kya, 5k ke andar',
  );
  const keys = parsed.requirements.map((need) => need.key);
  assert.ok(keys.includes('beachfront'));
  assert.ok(keys.includes('late_checkout'));
  assert.equal(parsed.budgetPerNight, 5000);
});

test('beachfront scoring uses keywords, category and coastal location, never Jaipur', () => {
  const needs = {
    requirements: [
      { key: 'beachfront' },
      { key: 'pool' },
      { key: 'late_checkout' },
      { key: 'pet_friendly' },
    ],
    budgetPerNight: 30000,
  };
  const jaipur = scoreTripNeeds({
    title: 'Villa in Jaipur',
    description: 'Private pool. Pets allowed. Late checkout available.',
    amenities: ['Pool', 'Pets allowed', 'Late checkout'],
    category: 'Villas',
    propertyType: 'Entire villa',
    location: { city: 'Jaipur', state: 'Rajasthan', address: 'Civil Lines, Jaipur' },
    price: 7800,
  }, needs);
  assert.equal(jaipur.requirementStates.beachfront, 'not-mentioned');
  assert.deepEqual(jaipur.notMentionedRequirements, ['Beachfront']);
  assert.equal(jaipur.matchedCount, 4);
  assert.equal(jaipur.totalCount, 5);
  // Raw score would be 80%; capped so it cannot look like a beach match.
  assert.equal(tripFitPercent(jaipur.score), 49);
  assert.equal(tripFitExplanation(jaipur)[0].text, '— Beachfront not confirmed');

  const byCategory = scoreTripNeeds({
    description: 'Pool, pets allowed, late checkout.',
    amenities: [],
    category: 'Beach Houses',
    propertyType: 'Entire home',
    location: { city: 'Kumarakom', state: 'Kerala' },
    price: 9000,
  }, needs);
  assert.equal(byCategory.requirementStates.beachfront, 'matched');
  assert.equal(tripFitPercent(byCategory.score), 100);

  const byCoastalLocation = scoreTripNeeds({
    description: 'Pool, pets allowed, late checkout.',
    amenities: [],
    category: 'Trending',
    propertyType: 'Hotel room',
    location: { city: 'Alleppey', state: 'Kerala', address: 'Punnamada, Alleppey' },
    price: 6400,
  }, needs);
  assert.equal(byCoastalLocation.requirementStates.beachfront, 'matched');
});

test('beachfront hard filter excludes Jaipur when beach stays exist, falls back capped otherwise', () => {
  const needs = {
    requirements: [{ key: 'beachfront' }, { key: 'pool' }, { key: 'pet_friendly' }],
    budgetPerNight: 30000,
  };
  const jaipur = {
    _id: 'jaipur',
    description: 'Private pool. Pets allowed.',
    amenities: ['Pool', 'Pets allowed'],
    category: 'Villas',
    location: { city: 'Jaipur', state: 'Rajasthan' },
    price: 7800,
  };
  const goa = {
    _id: 'goa',
    description: 'Beachfront house with a pool. Pets allowed.',
    amenities: ['Pool', 'Pets allowed', 'Beach access'],
    category: 'Beachfront',
    location: { city: 'Morjim', state: 'Goa' },
    price: 9500,
  };
  const zero = {
    _id: 'zero',
    description: 'Simple inland room.',
    amenities: [],
    category: 'Hotels',
    location: { city: 'Jaipur', state: 'Rajasthan' },
    price: 45000,
  };
  assert.deepEqual(
    filterTripFitResults([jaipur, goa, zero], needs).map((listing) => listing._id),
    ['goa'],
  );
  // No beach evidence anywhere: best available remains, but capped.
  const fallback = filterTripFitResults([jaipur, zero], needs);
  assert.deepEqual(fallback.map((listing) => listing._id), ['jaipur']);
  assert.equal(tripFitPercent(scoreTripNeeds(fallback[0], needs).score), 49);
});

test('tripFitPercent rounds and clamps the visible score', () => {
  assert.equal(tripFitPercent(0.75), 75);
  assert.equal(tripFitPercent(0.2), 20);
  assert.equal(tripFitPercent(2 / 3), 67);
  assert.equal(tripFitPercent(0), 0);
  assert.equal(tripFitPercent(1.4), 100);
  assert.equal(tripFitPercent(-0.2), 0);
});
