import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasClassicContext,
  initialUnifiedSearch,
  tripFitIsActive,
  unifiedSearchReducer,
} from './unifiedSearch.js';

const beachNeeds = {
  requirements: [
    { key: 'beachfront', label: 'Beachfront', importance: 3 },
    { key: 'pool', label: 'Pool', importance: 2 },
    { key: 'pet_friendly', label: 'Pet-friendly', importance: 2 },
  ],
  budgetPerNight: 30000,
  description: 'beach stay with pool and dog',
};

test('classic Search refines: beach needs survive Jaipur + dates', () => {
  let state = unifiedSearchReducer(initialUnifiedSearch, {
    type: 'needsEdited', needs: beachNeeds,
  });
  state = unifiedSearchReducer(state, {
    type: 'classicSubmitted',
    place: 'Jaipur', checkIn: '2026-12-28', checkOut: '2026-12-29', guests: 2,
  });
  assert.equal(state.needs, beachNeeds);
  assert.equal(state.place, 'Jaipur');
  assert.equal(state.checkIn, '2026-12-28');
  assert.equal(state.guests, 2);
  assert.equal(tripFitIsActive(state.needs), true);
  assert.equal(hasClassicContext(state), true);
});

test('new Trip Fit submission replaces stale needs and context', () => {
  // Previous search: beach/pool/late checkout in Manali, dates, guests.
  let state = {
    needs: beachNeeds, place: 'Manali',
    checkIn: '2027-01-02', checkOut: '2027-01-03', guests: 3,
    category: 'Beachfront', tripSubmitted: true,
  };
  // "trip with friends in manali" — place only, no needs/dates/guests.
  state = unifiedSearchReducer(state, {
    type: 'needsEdited',
    needs: { requirements: [], budgetPerNight: null, description: 'trip with friends in manali' },
  });
  state = unifiedSearchReducer(state, { type: 'tripFitParsed', place: 'Manali' });
  assert.deepEqual(state.needs.requirements, []);
  assert.equal(state.needs.budgetPerNight, null);
  assert.equal(state.place, 'Manali');
  assert.equal(state.checkIn, '');
  assert.equal(state.checkOut, '');
  assert.equal(state.guests, 1);
  assert.equal(state.category, 'All');
  assert.equal(state.tripSubmitted, true);
  assert.equal(tripFitIsActive(state.needs), false);
});

test('needs-only Trip Fit submission clears place/dates/guests', () => {
  let state = unifiedSearchReducer(initialUnifiedSearch, {
    type: 'classicSubmitted',
    place: 'Jaipur', checkIn: '2026-12-28', checkOut: '2026-12-29', guests: 2,
  });
  state = unifiedSearchReducer(state, {
    type: 'tripFitParsed', needs: beachNeeds,
  });
  assert.equal(state.needs, beachNeeds);
  assert.equal(state.place, '');
  assert.equal(state.checkIn, '');
  assert.equal(state.guests, 1);
  assert.equal(state.tripSubmitted, true);
  // Explicit context in the text is kept.
  state = unifiedSearchReducer(state, {
    type: 'tripFitParsed',
    place: 'Goa', checkIn: '2027-01-02', checkOut: '2027-01-05', guests: 4,
  });
  assert.equal(state.place, 'Goa');
  assert.equal(state.checkOut, '2027-01-05');
  assert.equal(state.guests, 4);
});

test('chip and capsule refinements still merge', () => {
  let state = unifiedSearchReducer(initialUnifiedSearch, {
    type: 'tripFitParsed', needs: beachNeeds, place: 'Goa',
  });
  state = unifiedSearchReducer(state, { type: 'contextEdited', guests: 3 });
  assert.equal(state.needs, beachNeeds);
  assert.equal(state.place, 'Goa');
  assert.equal(state.guests, 3);
  assert.equal(state.tripSubmitted, true);
  state = unifiedSearchReducer(state, {
    type: 'classicSubmitted', place: 'Jaipur', checkIn: '', checkOut: '', guests: 2,
  });
  assert.equal(state.needs, beachNeeds);
  assert.equal(state.tripSubmitted, true);
});

test('clear semantics: Trip Fit, classic, and all are distinct', () => {
  const full = {
    needs: beachNeeds, place: 'Goa',
    checkIn: '2026-12-28', checkOut: '2027-01-02', guests: 4, category: 'Villas', tripSubmitted: true,
  };
  const noNeeds = unifiedSearchReducer(full, { type: 'clearTripFit' });
  assert.equal(noNeeds.needs, null);
  assert.equal(noNeeds.place, 'Goa');
  assert.equal(noNeeds.guests, 4);

  const noClassic = unifiedSearchReducer(full, { type: 'clearClassic' });
  assert.equal(noClassic.needs, beachNeeds);
  assert.equal(noClassic.place, '');
  assert.equal(noClassic.checkIn, '');
  assert.equal(noClassic.guests, 1);

  const cleared = unifiedSearchReducer(full, { type: 'clearAll' });
  assert.deepEqual(cleared, { ...initialUnifiedSearch, category: 'Villas' });
});

test('context edits validate dates and clamp guests', () => {
  let state = unifiedSearchReducer(initialUnifiedSearch, {
    type: 'contextEdited', checkIn: '2026-12-28', checkOut: '2026-12-27',
  });
  assert.equal(state.checkOut, '');
  state = unifiedSearchReducer(state, { type: 'contextEdited', guests: 99 });
  assert.equal(state.guests, 20);
  state = unifiedSearchReducer(state, { type: 'contextEdited', place: '' });
  assert.equal(state.place, '');
});
