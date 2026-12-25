import test from 'node:test';
import assert from 'node:assert/strict';
import { findRoutes, normalizeRouteCity } from '../src/utils/routePlanner.js';
import { parseAbhiBusMarkdown } from '../src/services/abhiBusService.js';

test('normalizes aliases and town inputs', () => {
  assert.equal(normalizeRouteCity('New Delhi'), 'Delhi');
  assert.equal(normalizeRouteCity('Candolim, Goa'), 'Goa');
  assert.equal(normalizeRouteCity('Tapovan'), 'Rishikesh');
  assert.equal(normalizeRouteCity('Bangalore'), 'Bengaluru');
  assert.equal(normalizeRouteCity('Atlantis'), null);
});

test('Chandigarh to Udaipur offers via Jaipur, via Delhi and direct', () => {
  const { options } = findRoutes('Chandigarh', 'Udaipur', { date: '2026-12-28' });
  assert.ok(options.length >= 3 && options.length <= 5);
  const chains = options.map((o) => o.chain.join('>'));
  assert.ok(chains.some((c) => c === 'Chandigarh>Jaipur>Udaipur'));
  assert.ok(chains.some((c) => c === 'Chandigarh>Delhi>Udaipur'));
  assert.ok(chains.some((c) => c === 'Chandigarh>Udaipur'));
  const cheapest = options.find((o) => o.labels.includes('Cheapest'));
  const fastest = options.find((o) => o.labels.includes('Fastest'));
  assert.ok(cheapest && fastest);
  assert.ok(cheapest.totalCostInr[0] <= fastest.totalCostInr[0] || cheapest === fastest);
  assert.ok(fastest.totalDurationHrs <= cheapest.totalDurationHrs);
  for (const o of options) {
    assert.equal(o.priceType, 'estimate');
    assert.ok(o.legs.every((l) => l.bookingUrl.startsWith('https://')));
  }
});

test('same city and unknown city handled', () => {
  assert.equal(findRoutes('Delhi', 'New Delhi').options.length, 0);
  assert.equal(findRoutes('Delhi', 'Atlantis').options.length, 0);
});

test('parses AbhiBus markdown fare summary', () => {
  const parsed = parseAbhiBusMarkdown('### Jaipur → Udaipur\nMon, 28 Dec 2026 · 166 buses · from **₹315**');
  assert.equal(parsed.minFare, 315); assert.equal(parsed.busCount, 166);
  assert.equal(parseAbhiBusMarkdown('No buses found'), null);
  assert.equal(parseAbhiBusMarkdown(''), null);
});

import { bookingLink } from '../src/utils/routePlanner.js';

test('booking links are prefilled results pages', () => {
  const bus = bookingLink({ mode: 'bus', from: 'Chandigarh', to: 'Jaipur' }, '2026-12-29');
  assert.match(bus.url, /^https:\/\/www\.redbus\.in\/bus-tickets\/chandigarh-to-jaipur\?/);
  assert.match(bus.url, /fromCityName=Chandigarh/);
  assert.match(bus.url, /onward=29-Dec-2026/);
  const train = bookingLink({ mode: 'train', from: 'Jaipur', to: 'Udaipur' }, '2026-12-29');
  assert.equal(train.url, 'https://www.confirmtkt.com/rbooking/trains/from/JP/to/UDZ/29-12-2026');
  const flight = bookingLink({ mode: 'flight', from: 'Delhi', to: 'Udaipur' }, '2026-12-29');
  assert.match(decodeURIComponent(flight.url), /Flights from DEL to UDR on 2026-12-29/);
});

test('parses AbhiBus city ids for direct search URL', () => {
  const parsed = parseAbhiBusMarkdown('22 buses · from **₹749**\n- option 1 busRef: 1461/Chandigarh/241/Jaipur/2026-12-29/5170603253');
  assert.equal(parsed.fromId, '1461');
  assert.equal(parsed.toId, '241');
});

import { getRouteCities } from '../src/controllers/routeController.js';

test('route cities endpoint lists graph cities for suggestions', () => {
  let payload;
  getRouteCities({}, { json: (body) => { payload = body; } });
  assert.equal(payload.success, true);
  assert.ok(payload.data.cities.includes('Chandigarh'));
  assert.ok(payload.data.cities.includes('Udaipur'));
  assert.ok(payload.data.cities.length >= 29);
});
