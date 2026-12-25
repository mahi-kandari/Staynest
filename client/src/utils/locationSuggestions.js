// "Where" autocomplete suggestions built from the loaded listings:
// cities first, then areas (first part of the address), then listing
// titles — so typing "Candolim", "Tapovan" or "Ocean Pearl" all find
// the right stays. Selecting a suggestion fills the input with its
// `value`, which the server matches case-insensitively against title,
// city, state, country, address and description.

const normalize = (value) => String(value || '').trim().toLowerCase();

const areaFromAddress = (address, city) => {
  const area = String(address || '').split(',')[0].trim();
  if (!area || normalize(area) === normalize(city)) return '';
  return area;
};

const addressParts = (address) =>
  String(address || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

export const buildLocationSuggestions = (listings = [], query = '', popular = [], limit = 7) => {
  const cities = new Map(); // normalized city -> entry
  const areas = new Map();
  const titles = new Map();

  for (const listing of listings || []) {
    const city = listing?.location?.city?.trim();
    const state = listing?.location?.state?.trim();
    const title = listing?.title?.trim();

    if (city) {
      const key = normalize(city);
      const existing = cities.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        cities.set(key, {
          id: `city:${key}`,
          type: 'city',
          label: city,
          sublabel: state || 'India',
          value: city,
          count: 1,
        });
      }
    }

    for (const part of addressParts(listing?.location?.address)) {
      const area = areaFromAddress(part, city);
      if (!area) continue;
      const key = normalize(area);
      if (cities.has(key) || areas.has(key)) continue;
      areas.set(key, {
        id: `area:${key}`,
        type: 'area',
        label: area,
        sublabel: city ? `Area in ${city}` : 'Area',
        value: area,
        count: 1,
      });
    }

    if (title) {
      const key = normalize(title);
      if (!titles.has(key)) {
        titles.set(key, {
          id: `title:${key}`,
          type: 'title',
          label: title,
          sublabel: city ? `Stay in ${city}` : 'Stay',
          value: title,
          count: 1,
        });
      }
    }
  }

  // Popular destinations that have no loaded listing still suggest, so
  // the dropdown is useful before listings arrive.
  for (const destination of popular || []) {
    const key = normalize(destination);
    if (key && !cities.has(key)) {
      cities.set(key, {
        id: `city:${key}`,
        type: 'city',
        label: destination,
        sublabel: 'India',
        value: destination,
        count: 0,
      });
    }
  }

  const popularRank = new Map((popular || []).map((name, index) => [normalize(name), index]));
  const typeRank = { city: 0, area: 1, title: 2 };
  const needle = normalize(query);

  const matchRank = (entry) => {
    if (!needle) return 0;
    const label = normalize(entry.label);
    if (label.startsWith(needle)) return 0;
    if (label.split(/\s+/).some((word) => word.startsWith(needle))) return 1;
    if (label.includes(needle)) return 2;
    if (normalize(entry.sublabel).includes(needle)) return 3;
    return -1;
  };

  return [...cities.values(), ...areas.values(), ...titles.values()]
    .map((entry) => ({ entry, rank: matchRank(entry) }))
    .filter(({ rank }) => rank >= 0)
    .sort((left, right) => {
      if (!needle) {
        // Idle dropdown: popular cities first, then most-stays cities.
        const leftPopular = popularRank.get(normalize(left.entry.label)) ?? Number.MAX_SAFE_INTEGER;
        const rightPopular = popularRank.get(normalize(right.entry.label)) ?? Number.MAX_SAFE_INTEGER;
        return typeRank[left.entry.type] - typeRank[right.entry.type]
          || leftPopular - rightPopular
          || right.entry.count - left.entry.count
          || left.entry.label.localeCompare(right.entry.label);
      }
      return left.rank - right.rank
        || typeRank[left.entry.type] - typeRank[right.entry.type]
        || right.entry.count - left.entry.count
        || left.entry.label.localeCompare(right.entry.label);
    })
    .slice(0, limit)
    .map(({ entry }) => entry);
};
