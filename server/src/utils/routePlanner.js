import { ROUTE_CITIES, CITY_ALIASES, ROUTE_EDGES, AIRPORT_CODES, STATION_CODES } from '../data/routeGraph.js';

export function normalizeRouteCity(input) {
  if (!input || typeof input !== 'string') return null;
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return null;
  if (CITY_ALIASES[key]) return CITY_ALIASES[key];
  const exact = ROUTE_CITIES.find((c) => c.toLowerCase() === key);
  if (exact) return exact;
  // "Candolim, Goa" / "Tapovan, Rishikesh" style inputs
  for (const part of key.split(',').map((p) => p.trim())) {
    if (CITY_ALIASES[part]) return CITY_ALIASES[part];
    const hit = ROUTE_CITIES.find((c) => c.toLowerCase() === part);
    if (hit) return hit;
  }
  return null;
}

const adjacency = new Map();
for (const edge of ROUTE_EDGES) {
  for (const [a, b] of [[edge.from, edge.to], [edge.to, edge.from]]) {
    if (!adjacency.has(a)) adjacency.set(a, []);
    adjacency.get(a).push({ ...edge, from: a, to: b });
  }
}

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// date is YYYY-MM-DD; returns { dmy: '29-12-2026', dMonY: '29-Dec-2026' } or null
function dateParts(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  if (!m) return null;
  return { dmy: `${m[3]}-${m[2]}-${m[1]}`, dMonY: `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}` };
}
const slug = (city) => city.toLowerCase().replace(/\s+/g, '-');

// Prefilled results-page links (verified 2026-12-25):
// bus   redBus route page with city names + onward date (live legs are
//       upgraded to AbhiBus direct search in abhiBusService)
// train ConfirmTkt /rbooking/trains/from/{code}/to/{code}/{DD-MM-YYYY}
//       (200, results list, no login wall unlike IRCTC)
// flight Google Flights natural-language query (200, reliably prefilled;
//       ixigo needs airport codes + DDMMYYYY and bot-blocks some clients)
export function bookingLink(leg, date) {
  const d = dateParts(date);
  if (leg.mode === 'bus') {
    const params = new URLSearchParams({ fromCityName: leg.from, toCityName: leg.to, ref: 'search' });
    if (d) { params.set('onward', d.dMonY); params.set('doj', d.dMonY); }
    return { url: `https://www.redbus.in/bus-tickets/${slug(leg.from)}-to-${slug(leg.to)}?${params}`, provider: 'redBus' };
  }
  if (leg.mode === 'train') {
    const from = STATION_CODES[leg.from]; const to = STATION_CODES[leg.to];
    if (from && to) {
      return { url: `https://www.confirmtkt.com/rbooking/trains/from/${from}/to/${to}${d ? `/${d.dmy}` : ''}`, provider: 'ConfirmTkt' };
    }
    return { url: 'https://www.confirmtkt.com/', provider: 'ConfirmTkt' };
  }
  if (leg.mode === 'flight') {
    const from = AIRPORT_CODES[leg.from] || leg.from;
    const to = AIRPORT_CODES[leg.to] || leg.to;
    const q = `Flights from ${from} to ${to}${date && d ? ` on ${date}` : ''}`;
    return { url: `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`, provider: 'Google Flights' };
  }
  return { url: `https://www.google.com/maps/dir/${encodeURIComponent(leg.from)}/${encodeURIComponent(leg.to)}`, provider: 'Maps' };
}

const mid = ([a, b]) => (a + b) / 2;

function toOption(legs, date) {
  const durationHrs = legs.reduce((s, l) => s + mid(l.durationHrs), 0)
    + Math.max(0, legs.length - 1) * 1.5; // layover buffer per change
  const costMid = legs.reduce((s, l) => s + mid(l.costInr), 0);
  return {
    legs: legs.map((l) => {
      const link = bookingLink(l, date);
      return { ...l, priceType: 'estimate', bookingUrl: link.url, bookingProvider: link.provider };
    }),
    chain: [legs[0].from, ...legs.map((l) => l.to)],
    changes: legs.length - 1,
    totalDurationHrs: Math.round(durationHrs * 10) / 10,
    totalCostInr: [
      legs.reduce((s, l) => s + l.costInr[0], 0),
      legs.reduce((s, l) => s + l.costInr[1], 0),
    ],
    costMid,
    priceType: 'estimate',
    labels: [],
  };
}

export function findRoutes(fromInput, toInput, { date } = {}) {
  const from = normalizeRouteCity(fromInput);
  const to = normalizeRouteCity(toInput);
  if (!from || !to) return { from, to, options: [] };
  if (from === to) return { from, to, options: [], sameCity: true };

  const paths = [];
  const walk = (city, visited, legs) => {
    if (legs.length > 3) return;
    if (city === to && legs.length) { paths.push([...legs]); return; }
    if (legs.length === 3) return;
    for (const edge of adjacency.get(city) || []) {
      if (visited.has(edge.to)) continue;
      // Avoid silly detours: 3-leg paths only if they reach destination
      visited.add(edge.to); legs.push(edge);
      walk(edge.to, visited, legs);
      legs.pop(); visited.delete(edge.to);
    }
  };
  walk(from, new Set([from]), []);

  // Keep sensible paths: <=2 legs always; 3 legs only if among cheapest
  let options = paths.map((legs) => toOption(legs, date));
  const twoLeg = options.filter((o) => o.legs.length <= 2);
  const cheapestTwo = twoLeg.length ? Math.min(...twoLeg.map((o) => o.costMid)) : Infinity;
  options = options.filter((o) => o.legs.length <= 2 || o.costMid < cheapestTwo);

  // Dedupe identical chain+modes, keep cheapest variant
  const byKey = new Map();
  for (const o of options.sort((a, b) => a.costMid - b.costMid)) {
    const key = `${o.chain.join('>')}|${o.legs.map((l) => l.mode).join(',')}`;
    if (!byKey.has(key)) byKey.set(key, o);
  }
  options = [...byKey.values()];

  const cheapest = [...options].sort((a, b) => a.costMid - b.costMid)[0];
  const fastest = [...options].sort((a, b) => a.totalDurationHrs - b.totalDurationHrs)[0];
  const fewest = [...options].sort((a, b) => a.changes - b.changes || a.costMid - b.costMid)[0];
  if (cheapest) cheapest.labels.push('Cheapest');
  if (fastest && fastest !== cheapest) fastest.labels.push('Fastest');
  else if (fastest) fastest.labels.push('Fastest');
  if (fewest && !fewest.labels.includes('Fewest changes')) fewest.labels.push('Fewest changes');

  // Order: labelled first (cheapest, fastest, fewest), then by cost; cap 5
  const rank = (o) => (o === cheapest ? 0 : o === fastest ? 1 : o === fewest ? 2 : 3);
  options.sort((a, b) => rank(a) - rank(b) || a.costMid - b.costMid);
  const perChain = new Map();
  const capped = options.filter((o) => {
    const key = o.chain.join('>');
    const n = (perChain.get(key) || 0) + 1;
    perChain.set(key, n);
    return n <= 2 || o.labels.length > 0;
  });
  return { from, to, options: capped.slice(0, 5).map(({ costMid, ...o }) => o) };
}
