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
  pool: { label: 'Pool', keywords: ['pool', 'swimming pool'] },
  pet_friendly: { label: 'Pet-friendly', keywords: ['pet-friendly', 'pets allowed', 'pets welcome'] },
};

export const TRIP_FIT_CHIPS = [
  { id: 'work', label: 'Work-friendly', requirementKeys: ['wifi', 'workspace'] },
  { id: 'stairs', label: 'No stairs', requirementKeys: ['ground_floor_or_elevator'] },
  { id: 'parents', label: 'With parents', requirementKeys: ['family_friendly'] },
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

export const scoreTripNeeds = (listing, needs) => {
  const text = listingText(listing);
  const matchedRequirements = [];
  const unavailableRequirements = [];
  const notMentionedRequirements = [];

  for (const need of needs?.requirements || []) {
    const definition = NEEDS[need.key];
    if (!definition) continue;
    const evidence = keywordEvidence(text, definition.keywords);
    if (evidence.matched) matchedRequirements.push(definition.label);
    else if (evidence.unavailable) unavailableRequirements.push(definition.label);
    else notMentionedRequirements.push(definition.label);
  }

  const budget = Number(needs?.budgetPerNight);
  const hasBudget = Number.isFinite(budget) && budget > 0;
  const withinBudget = hasBudget ? Number(listing.price) <= budget : null;
  const totalCount = matchedRequirements.length
    + unavailableRequirements.length
    + notMentionedRequirements.length
    + (hasBudget ? 1 : 0);

  return {
    matchedRequirements,
    unavailableRequirements,
    notMentionedRequirements,
    withinBudget,
    matchedCount: matchedRequirements.length + (withinBudget ? 1 : 0),
    totalCount,
    score: totalCount ? (matchedRequirements.length + (withinBudget ? 1 : 0)) / totalCount : 0,
  };
};

export const tripFitHref = (listingId, needs) => {
  const params = new URLSearchParams();
  const keys = [...new Set((needs?.requirements || [])
    .map((need) => need.key)
    .filter((key) => Object.hasOwn(NEEDS, key)))];
  const budget = Number(needs?.budgetPerNight);
  if (keys.length) params.set('tf', keys.join(','));
  if (Number.isFinite(budget) && budget > 0) params.set('budget', String(budget));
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
