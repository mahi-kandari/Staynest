import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocationSuggestions } from './locationSuggestions.js';

const listings = [
  {
    title: 'Ocean Pearl Candolim',
    location: { city: 'Candolim', state: 'Goa', address: 'Fort Aguada Road, Candolim' },
  },
  {
    title: 'Beach House in Morjim',
    location: { city: 'Morjim', state: 'Goa', address: 'Morjim Beach Road, Morjim' },
  },
  {
    title: 'Ganga Serenity Wellness Hotel',
    location: { city: 'Rishikesh', state: 'Uttarakhand', address: 'Tapovan, Rishikesh' },
  },
  {
    title: 'Urban Nest Boutique Hotel',
    location: { city: 'Bengaluru', state: 'Karnataka', address: '100 Feet Road, Indiranagar, Bengaluru' },
  },
  {
    title: 'Pinewood Haven Manali',
    location: { city: 'Manali', state: 'Himachal Pradesh', address: 'Shuru Village, Manali' },
  },
  {
    title: 'Himalayan Vista Manali',
    location: { city: 'Manali', state: 'Himachal Pradesh', address: 'Old Manali Road, Manali' },
  },
];

test('typing a city suggests the city first, case-insensitively', () => {
  const [first] = buildLocationSuggestions(listings, 'candolim');
  assert.equal(first.type, 'city');
  assert.equal(first.label, 'Candolim');
  assert.equal(first.value, 'Candolim');
});

test('areas from addresses are suggestible', () => {
  const labels = buildLocationSuggestions(listings, 'tapovan').map((s) => s.label);
  assert.ok(labels.includes('Tapovan'));
  const indiranagar = buildLocationSuggestions(listings, 'indiranagar');
  assert.equal(indiranagar[0].label, 'Indiranagar');
  assert.equal(indiranagar[0].type, 'area');
});

test('listing titles are suggestible', () => {
  const [first] = buildLocationSuggestions(listings, 'ocean pearl');
  assert.equal(first.type, 'title');
  assert.equal(first.value, 'Ocean Pearl Candolim');
});

test('cities are deduped and ranked before titles', () => {
  const suggestions = buildLocationSuggestions(listings, 'manali');
  assert.equal(suggestions.filter((s) => s.type === 'city').length, 1);
  assert.equal(suggestions[0].type, 'city');
});

test('empty query shows popular destinations first', () => {
  const suggestions = buildLocationSuggestions(listings, '', ['Jaipur', 'Candolim', 'Manali']);
  assert.deepEqual(
    suggestions.slice(0, 3).map((s) => s.label),
    ['Jaipur', 'Candolim', 'Manali'],
  );
});

test('no match returns an empty list for the empty state', () => {
  assert.deepEqual(buildLocationSuggestions(listings, 'zzzz'), []);
});
