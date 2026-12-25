import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheapestRouteSummary } from './routeSummary.js';

test('summary names origin, cheapest fare, via city and way count', () => {
  const options = [
    { labels: ['Fastest'], totalCostInr: [3200, 7000], chain: ['Delhi', 'Udaipur'] },
    { labels: ['Cheapest'], totalCostInr: [575, 1900], chain: ['Delhi', 'Jaipur', 'Udaipur'] },
  ];
  assert.equal(
    cheapestRouteSummary(options, 'Delhi'),
    'from Delhi · cheapest ₹575 via Jaipur · 2 ways',
  );
});

test('summary falls back to lowest fare and says direct with no via', () => {
  const options = [{ labels: [], totalCostInr: [187, 300], chain: ['Dehradun', 'Rishikesh'] }];
  assert.equal(
    cheapestRouteSummary(options, 'Dehradun'),
    'from Dehradun · cheapest ₹187 direct · 1 way',
  );
  assert.equal(cheapestRouteSummary([], 'Delhi'), '');
  assert.equal(cheapestRouteSummary(options, ''), '');
});
