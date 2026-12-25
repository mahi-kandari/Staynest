// Live bus fares via AbhiBus MCP (keyless, read-only, anonymous).
// POST https://www.abhibus.com/mcp JSON-RPC tools/call search_buses.
// Response is SSE/markdown: "166 buses · from ₹315". We parse min fare +
// count only. Any failure => null, caller keeps the estimate. Cached 30min.
const cache = new Map();
const TTL_MS = 30 * 60 * 1000;

export function parseAbhiBusMarkdown(text) {
  if (!text || typeof text !== 'string') return null;
  const countMatch = text.match(/([\d,]+)\s+buses/i);
  const fareMatch = text.match(/from\s*\*\*₹([\d,]+)\*\*/i) || text.match(/from\s*₹([\d,]+)/i);
  if (!fareMatch) return null;
  const minFare = Number(fareMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(minFare) || minFare <= 0) return null;
  // busRef: {fromId}/{From}/{toId}/{To}/{date}/{serviceId} — ids power the
  // direct prefilled search URL /bus_search/{From}/{id}/{To}/{id}/{DD-MM-YYYY}/O
  const refMatch = text.match(/busRef:\s*(\d+)\/([^/\s]+)\/(\d+)\/([^/\s]+)\//);
  return {
    minFare,
    busCount: countMatch ? Number(countMatch[1].replace(/,/g, '')) : null,
    fromId: refMatch ? refMatch[1] : null,
    toId: refMatch ? refMatch[3] : null,
  };
}

export async function fetchLiveBusFare(from, to, date, fetchImpl = fetch) {
  const key = `${from}|${to}|${date || ''}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  let value = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetchImpl('https://www.abhibus.com/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'search_buses', arguments: { source: from, destination: to, ...(date ? { jdate: date } : {}), page: 1 } },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const raw = await res.text();
      const dataLine = raw.split('\n').find((l) => l.startsWith('data:'));
      const payload = JSON.parse(dataLine ? dataLine.slice(5) : raw);
      const text = payload?.result?.content?.map((c) => c.text || '').join('\n') || '';
      value = parseAbhiBusMarkdown(text);
    }
  } catch {
    value = null; // graceful fallback to estimate
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}

function abhiBusSearchUrl(leg, live, date) {
  if (!live.fromId || !live.toId) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const dmy = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  if (!dmy) return null;
  return `https://www.abhibus.com/bus_search/${encodeURIComponent(leg.from)}/${live.fromId}/${encodeURIComponent(leg.to)}/${live.toId}/${dmy}/O`;
}

export async function enrichWithLiveBusFares(options, date) {
  const busLegs = new Map();
  for (const option of options) {
    for (const leg of option.legs) {
      if (leg.mode === 'bus') busLegs.set(`${leg.from}|${leg.to}`, leg);
    }
  }
  // Cap live lookups per request; parallel, each with own timeout.
  const entries = [...busLegs.entries()].slice(0, 4);
  const results = [];
  for (const [key, leg] of entries) {
    // Sequential: the keyless endpoint is slow under parallel load.
    results.push([key, await fetchLiveBusFare(leg.from, leg.to, date)]);
  }
  const liveByKey = new Map(results.filter(([, v]) => v));
  if (!liveByKey.size) return options;

  return options.map((option) => {
    let anyLive = false;
    const legs = option.legs.map((leg) => {
      const live = leg.mode === 'bus' ? liveByKey.get(`${leg.from}|${leg.to}`) : null;
      if (!live) return leg;
      anyLive = true;
      return {
        ...leg,
        priceType: 'live',
        liveFareFrom: live.minFare,
        liveBusCount: live.busCount,
        costInr: [live.minFare, Math.max(live.minFare, leg.costInr[1])],
        // Direct prefilled AbhiBus results when ids+date known; otherwise
        // keep the redBus route link from the planner (never the 404 slug).
        ...(abhiBusSearchUrl(leg, live, date)
          ? { bookingUrl: abhiBusSearchUrl(leg, live, date), bookingProvider: 'AbhiBus' }
          : {}),
      };
    });
    if (!anyLive) return option;
    return {
      ...option,
      legs,
      priceType: legs.every((l) => l.priceType === 'live') ? 'live' : 'mixed',
      totalCostInr: [
        legs.reduce((s, l) => s + l.costInr[0], 0),
        legs.reduce((s, l) => s + l.costInr[1], 0),
      ],
    };
  });
}
